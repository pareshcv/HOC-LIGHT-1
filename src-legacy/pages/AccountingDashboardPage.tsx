import { fetchReadWithRetry } from '../utils/mobileReadRetry';
import { OrderQuantityRevisionPanel } from '../components/dashboard/OrderQuantityRevisionPanel';
import { isQuantityRevisionBillable } from '../utils/orderQuantityRevision';
import { hasInquiryPiInMonth, hasOrderPiInMonth } from '../utils/accountingHistoryMonth';
import { formatPiSplitShareMessage } from '../utils/piShareMessage';
import { useEnsureQueueRows } from '../hooks/useEnsureQueueRows';
import { InternalProformaInvoiceGenerator } from '../components/dashboard/InternalProformaInvoiceGenerator';
import { AccountingBankDetailsSettings } from '../components/dashboard/AccountingBankDetailsSettings';
import { StaffProfileSettingsSection } from '../components/dashboard/StaffProfileSettingsSection';
import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { CompanyRunningOrdersTab } from '../components/dashboard/CompanyRunningOrdersTab';
import { useOrderMonthOptions } from '../components/dashboard/MonthlyOrderReport';
import { MonthSelect } from '../components/dashboard/MonthSelect';
import { currentReportMonth } from '../utils/reportMonth';
import { onAppDataRefresh, registerBackgroundRefresh } from '../utils/appDataRefresh';
import { getApprovedPi, getApprovedPiPaymentBreakdown } from '../utils/accountingProvenance';
import { compareFinalInvoiceToPi, compareBillingSplitToInvoice, getPiBillingPaymentExpectation } from '../utils/billingReconciliation';
import { getInquiryPiHistory } from '../utils/inquiryPiHistory';
import { formatInstructionByline, getInstructionAuthor, getOrderInstructionHistory } from '../utils/instructionHistoryUtils';
import { stockJvItems } from '../utils/stockJvUtils';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import React, { useState, useEffect, useRef } from 'react';
import {
  isAccountingBillingHistory, isAccountingBillingPending,
  isAccountingDispatchWithBillInMonth, isAccountingDispatchWithoutBill,
  isAccountingFinishedStockChangePending, isAccountingOrderPiPending,
  isAccountingOrderPiRevision, isAccountingStockJournalPending
} from '../utils/accountingOrderQueuePredicates';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { getAppNavigationSnapshotValue, isAppNavigationState, replaceAppNavigationSnapshot } from '../utils/appNavigationHistory';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { playIncomingChime } from '../utils/incomingChime';
import { OrderRecord, PIRevision, DeliveryPart, StockJvRecord, EnquiryRecord } from '../types';
import { calculateItemQuantities, calculateOrderDeliverableQty, calculateOrderAcceptedQty } from '../utils/orderQuantityUtils';
import { getYearMonth, sortByOldestFirst, sortByNewestFirst } from '../utils/pipelineDateUtils';
import { formatOrderItemLine, getCleanOrderInstructionEntries, getCleanOrderInstructions, getAlternatingOrderCardClass, isOrderCancelled, getOrderCardStateAttributes } from '../utils/universalOrderItemUtils';
import { 
  FileText, 
  Receipt, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Search, 
  Upload, 
  ExternalLink, 
  Plus, 
  RefreshCw, 
  Layers, 
  DollarSign, 
  Send, 
  Eye, 
  ShieldCheck, 
  ChevronRight, 
  Filter, 
  Paperclip, 
  Check, 
  Boxes, 
  Printer, 
  Calendar, 
  Building2, 
  Download, 
  ArrowUpRight, 
  FileDown,
  Truck,
  X,
  Camera,
  Copy,
  AlertTriangle,
  Edit3,
  Pencil,
  Key,
  User,
  ArrowUpDown
} from 'lucide-react';
import { UniversalOrderSortOption, sortOrdersUniversally, UNIVERSAL_SORT_OPTIONS } from '../utils/orderSortingUtils';
import { OperationalDashboardLayout, NavItem } from '../components/dashboard/OperationalDashboardLayout';
import { useHorizontalScrollRetention } from '../hooks/useHorizontalScrollRetention';
import { PipelineDistributionCards, DistributionCardItem } from '../components/dashboard/PipelineDistributionCards';
import { OrderItemMatrixTable } from '../components/dashboard/OrderItemMatrixTable';
import { MatrixScrollContainer } from '../components/common/MatrixScrollContainer';
import { compressImageFile, compressImageForUpload } from '../utils/imageCompression';
import { ProformaInvoiceMatrixView } from '../components/dashboard/ProformaInvoiceMatrixView';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { ShopCardTitle } from '../components/dashboard/ShopCardTitle';
import { UniversalOrderSearchPage } from './UniversalOrderSearchPage';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { QrCodeScannerModal } from '../components/common/QrCodeScannerModal';
import { RichWhatsAppPasteBox } from '../components/common/RichWhatsAppPasteBox';
import { getRecordedStorekeeperName } from '../utils/storekeeperName';
import { getDisplayOrderReference } from '../utils/orderRouteBadge';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';
import { AccountingCustomerManagementPage } from './AccountingCustomerManagementPage';
import { MountingPcbTab } from '../components/dashboard/MountingPcbTab';

class AccountingDashboardPageBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null; componentStack: string; copied: boolean }
> {
  state = { error: null as Error | null, componentStack: '', copied: false };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[AccountingDashboardPage] Render failed', error, info.componentStack);
    this.setState({ componentStack: info.componentStack || '' });
  }

  copyDiagnostics = async () => {
    const { error, componentStack } = this.state;
    if (!error || !navigator.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(`Error: ${error.name}: ${error.message}\nComponent stack: ${componentStack}`);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen bg-slate-100 p-4 sm:p-8" role="alert">
          <div className="mx-auto max-w-xl rounded-2xl border border-rose-200 bg-white p-5 text-center shadow-sm sm:p-7">
            <h1 className="text-base font-bold text-slate-900">Accounting dashboard could not be displayed.</h1>
            <p className="mt-2 text-sm text-slate-600">The page hit a render error. Retry the dashboard or copy the diagnostic details for support.</p>
            <pre className="mt-3 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-2 text-left text-[11px] text-slate-700">{this.state.error.name}: {this.state.error.message}{this.state.componentStack ? `\n${this.state.componentStack}` : ''}</pre>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={() => this.setState({ error: null, componentStack: '', copied: false })} className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-800">
                Retry dashboard
              </button>
              <button type="button" onClick={this.copyDiagnostics} className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-200">
                {this.state.copied ? 'Copied' : 'Copy error details'}
              </button>
            </div>
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}

export interface AccountingDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  embeddedInAdmin?: boolean;
  initialNavTab?: string;
}

const getPiShareMessageContext = (record: any) => ({
  partyName: record?.customerShopName || record?.companyName || record?.shopName || record?.customerName,
  salesRepName: record?.salesRepName,
});

const AccountingDashboardPageContent: React.FC<AccountingDashboardPageProps> = ({ 
  setCurrentView,
  embeddedInAdmin = false,
  initialNavTab = 'inquiry_pi'
}) => {
  const { memberUser, logout } = useCustomerAuth();
  const { openDocumentViewer } = useDocumentViewer();

  const [activeNavTab, setActiveNavTabState] = useState<string>(() => {
    const savedTab = getAppNavigationSnapshotValue('hocDashboardTab', initialNavTab, ['company_running_orders', 'order_search', 'inquiry_pi', 'order_pi', 'inquiry_pi_revisions', 'pi_revisions', 'stock_jv', 'finished_stock_change', 'pcb_mount_pending', 'jv_history', 'finished_stock_history', 'pcb_mount_history', 'billing', 'billing_history', 'delivery_without_bill', 'delivery_with_bill', 'delivery_dispatch', 'proforma_invoice', 'stock_journal', 'billing_stage', 'delivery_stage', 'mounting_pcb', 'bank_details', 'profile_settings'] as const);
    return savedTab === 'delivery_dispatch' || savedTab === 'delivery_stage' ? 'delivery_without_bill' : savedTab === 'proforma_invoice' ? 'inquiry_pi' : savedTab === 'stock_journal' ? 'stock_jv' : savedTab === 'billing_stage' ? 'billing' : savedTab;
  });
  const activeNavTabRef = useRef(activeNavTab);
  activeNavTabRef.current = activeNavTab;
  const setActiveNavTab = (tab: string) => {
    const normalizedTab = tab === 'delivery_dispatch' ? 'delivery_without_bill' : tab === 'proforma_invoice' || tab === 'stock_journal' || tab === 'billing_stage' || tab === 'delivery_stage' ? ({ proforma_invoice: 'inquiry_pi', stock_journal: 'stock_jv', billing_stage: 'billing', delivery_stage: 'delivery_without_bill' } as Record<string, string>)[tab] : tab;
    setActiveNavTabState(normalizedTab);
    replaceAppNavigationSnapshot({ hocDashboardTab: normalizedTab });
  };
  const { scrollRef: accountingSubtabsScrollRef, rememberScroll: rememberAccountingSubtabsScroll, preserveScrollOnChange: preserveAccountingSubtabScroll } = useHorizontalScrollRetention<HTMLDivElement>('accounting-dashboard-subtabs', activeNavTab);
  const accountingStageForTab = (tab: string) => {
    if (['inquiry_pi', 'order_pi', 'inquiry_pi_revisions', 'pi_revisions', 'proforma_invoice'].includes(tab)) return 'proforma_invoice';
    if (['stock_jv', 'finished_stock_change', 'pcb_mount_pending', 'jv_history', 'finished_stock_history', 'pcb_mount_history', 'stock_journal'].includes(tab)) return 'stock_journal';
    if (['billing', 'billing_history', 'billing_stage'].includes(tab)) return 'billing_stage';
    if (['delivery_without_bill', 'delivery_with_bill', 'delivery_dispatch', 'delivery_stage'].includes(tab)) return 'delivery_stage';
    return tab;
  };
  const defaultAccountingTab = (stage: string) => ({
    proforma_invoice: 'inquiry_pi', stock_journal: 'stock_jv', billing_stage: 'billing', delivery_stage: 'delivery_without_bill'
  } as Record<string, string>)[stage] || stage;
  const selectAccountingStage = (stage: string) => setActiveNavTab(defaultAccountingTab(stage));

  useEffect(() => {
    const restoreTab = (event: PopStateEvent) => {
      if (!isAppNavigationState(event.state) || typeof event.state.hocDashboardTab !== 'string') return;
      const allowed = ['company_running_orders', 'order_search', 'inquiry_pi', 'order_pi', 'inquiry_pi_revisions', 'pi_revisions', 'stock_jv', 'finished_stock_change', 'pcb_mount_pending', 'jv_history', 'finished_stock_history', 'pcb_mount_history', 'mounting_pcb', 'billing', 'billing_history', 'delivery_without_bill', 'delivery_with_bill', 'delivery_dispatch', 'proforma_invoice', 'stock_journal', 'billing_stage', 'delivery_stage', 'bank_details', 'profile_settings'];
      if (allowed.includes(event.state.hocDashboardTab)) setActiveNavTabState(event.state.hocDashboardTab === 'delivery_dispatch' ? 'delivery_without_bill' : defaultAccountingTab(event.state.hocDashboardTab));
    };
    window.addEventListener('popstate', restoreTab);
    return () => window.removeEventListener('popstate', restoreTab);
  }, []);
  useNotificationCategoryRead('ACCOUNTING', getNotificationCategoryForTab('ACCOUNTING', activeNavTab));
  useNotificationTargetListener(['accounting-dashboard'], target => {
    const category = getNotificationCategory({ ...target, role: 'ACCOUNTING' });
    const targetTab = category === 'inquiry_pi'
      ? 'inquiry_pi'
      : category === 'stock_jv'
        ? 'stock_jv'
        : category === 'finished_stock_jv'
          ? 'finished_stock_change'
          : category === 'pcb_mount_jv'
            ? 'pcb_mount_pending'
            : category === 'billing_history'
              ? 'billing_history'
              : category === 'billing'
                ? 'billing'
                : category === 'dispatch_billed'
                  ? 'delivery_with_bill'
                  : 'order_pi';
    setActiveNavTab(targetTab);
    setSearchQuery('');
    highlightNotificationTarget(target);
  });
  const [orderMonth, setOrderMonth] = useState(currentReportMonth);
  const orderMonthRef = React.useRef(orderMonth);
  const [loadedOrderMonth, setLoadedOrderMonth] = useState<string>();
  const isOrderMonthLoaded = loadedOrderMonth === orderMonth;
  const { options: orderMonthOptions } = useOrderMonthOptions('accounting');
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('accounting:orders', []);
  const [ordersFeedError, setOrdersFeedError] = useState('');
  const [ordersLastSuccessfulRefresh, setOrdersLastSuccessfulRefresh] = useState<string | null>(null);
  const ordersRequestSequenceRef = useRef(0);
  const accountingRequestRef = useRef<AbortController | null>(null);
  const [loadedFeeds, setLoadedFeeds] = useState({
    orders: false, inquiryPending: false, inquiries: false, material: false, finished: false, pcb: false
  });
  const [hasOlderOrders, setHasOlderOrders] = useState(false);
  const [olderOrdersCursor, setOlderOrdersCursor] = useState<string | null>(null);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [totalOrderCount, setTotalOrderCount] = useState(0);
  const [accountingOrderCounts, setAccountingOrderCounts] = useState({ orderPiPending: 0, stockJvPending: 0, finishedStockChangePending: 0, billingPending: 0, piRevisions: 0, billingHistory: 0, billingTotalAmount: 0, dispatch: 0, dispatchWithoutBill: 0, dispatchWithBill: 0 });
  const [factoryOrderCounts, setFactoryOrderCounts] = useState({ total: 0, running: 0, completed: 0, cancelled: 0, rejected: 0 });
  const [inquiryPis, setInquiryPis] = useDashboardSnapshotState<EnquiryRecord[]>('accounting:inquiry-pis', []);
  const inquiryPiLoadedQueryRef = useRef<string | null>(null);
  const pcbJournalLoadedQueryRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const searchQueryRef = useRef(searchQuery);
  searchQueryRef.current = searchQuery;
  const [orderSortOption, setOrderSortOption] = useState<UniversalOrderSortOption>('NEWEST_FIRST');
  const [syncing, setSyncing] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);

  const [copyToast, setCopyToast] = useState<string>('');
  const [incomingBanner, setIncomingBanner] = useState<string | null>(null);
  const prevIncomingCountRef = useRef<number | null>(null);
  const hasInitializedRef = useRef(false);

  const handleScanSuccess = (scannedText: string) => {
    setIsScannerOpen(false);
    const q = scannedText.toLowerCase().trim();
    const matched = orders.find(o => 
      String(o.id).toLowerCase() === q || 
      String(o.masterOrderId).toLowerCase() === q ||
      String((o as any).orderNumber || '').toLowerCase() === q ||
      q.includes(String(o.id).toLowerCase()) ||
      (o.masterOrderId && q.includes(String(o.masterOrderId).toLowerCase()))
    );

    if (matched) {
      if (orderPiPendingOrders.some(o => o.id === matched.id)) {
        setActiveNavTab('order_pi');
      } else if (stockJvPendingOrders.some(o => o.id === matched.id)) {
        setActiveNavTab('stock_jv');
      } else if (billingPendingOrders.some(o => o.id === matched.id)) {
        setActiveNavTab('billing');
      } else if (completedBillingOrders.some(o => o.id === matched.id)) {
        setActiveNavTab('billing_history');
      } else if (dispatchOrders.some(o => o.id === matched.id)) {
        setActiveNavTab('delivery_dispatch');
      } else {
        setActiveNavTab('order_pi');
      }

      setSearchQuery(matched.masterOrderId || matched.id);
      setCopyToast(`Order #${matched.masterOrderId || matched.id} located on dashboard`);
      setTimeout(() => setCopyToast(''), 4000);

      setTimeout(() => {
        const el = document.getElementById(`order-card-${matched.id}`) || document.getElementById(`order-card-${matched.masterOrderId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.add('ring-4', 'ring-amber-400');
          setTimeout(() => el.classList.remove('ring-4', 'ring-amber-400'), 3000);
        }
      }, 300);
    } else {
      setCopyToast(`Order "${scannedText}" is not in your accounting queue`);
      setTimeout(() => setCopyToast(''), 4000);
    }
  };


  // Tab 1: Inquiry PI State
  const [selectedInquiryForPi, setSelectedInquiryForPi] = useState<EnquiryRecord | null>(null);
  const [viewingInquiryRevision, setViewingInquiryRevision] = useState<EnquiryRecord | null>(null);
  const [inquiryPiFile, setInquiryPiFile] = useState<string>('');
  const [inquiryPiFileName, setInquiryPiFileName] = useState<string>('');
  const [inquiryPiNotes, setInquiryPiNotes] = useState<string>('');
  const [inquiryPiSubmitting, setInquiryPiSubmitting] = useState<boolean>(false);
  const [inquiryPiSuccess, setInquiryPiSuccess] = useState<string>('');
  const [inquiryPiPaymentBreakdown, setInquiryPiPaymentBreakdown] = useState<Record<string, number | string> | null>(null);

  // Tab 2: Order PI Creation State
  const [selectedOrderForPi, setSelectedOrderForPi] = useState<OrderRecord | null>(null);
  const [piFileUrl, setPiFileUrl] = useState('');
  const [piFileName, setPiFileName] = useState('');
  const [piPaymentBreakdown, setPiPaymentBreakdown] = useState<Record<string, number | string> | null>(null);
  const [piInitialSnapshot, setPiInitialSnapshot] = useState<Record<string, any> | null>(null);
  const [accountingMessage, setAccountingMessage] = useState('');
  const [piChangeReason, setPiChangeReason] = useState('');
  const [piSubmitting, setPiSubmitting] = useState(false);
  const [piSuccessMessage, setPiSuccessMessage] = useState('');
  const [piErrorMessage, setPiErrorMessage] = useState('');

  // Tab 3: Stock Journal (JV) State & Verification Modal
  const [selectedOrderForJvPosting, setSelectedOrderForJvPosting] = useState<OrderRecord | null>(null);
  const [jvVerifiedItems, setJvVerifiedItems] = useState<{
    id?: string;
    modelNumber: string;
    productName: string;
    description?: string;
    itemType?: string;
    category?: string;
    orderedQuantity: number;
    readyStockQty?: number;
    actualIssuedQty: number;
    unit: string;
    checked: boolean;
    isRejected?: boolean;
    rawItem?: any;
  }[]>([]);
  const [jvNumberInput, setJvNumberInput] = useState<string>('');
  const [jvNotesInput, setJvNotesInput] = useState<string>('');
  const [jvSuccessMessage, setJvSuccessMessage] = useState<string>('');
  const [jvErrorMessage, setJvErrorMessage] = useState<string>('');
  const [jvPostingId, setJvPostingId] = useState<string | null>(null);
  const [jvSubmitting, setJvSubmitting] = useState(false);
  const [jvTerminationReason, setJvTerminationReason] = useState('');
  const [copiedJvOrderId, setCopiedJvOrderId] = useState(false);
  const [selectedFinishedStockOrder, setSelectedFinishedStockOrder] = useState<OrderRecord | null>(null);
  const [finishedJvNumberInput, setFinishedJvNumberInput] = useState('');
  const [finishedJvError, setFinishedJvError] = useState('');
  const [finishedJvSubmitting, setFinishedJvSubmitting] = useState(false);

  // Tab 4: Billing Submission State
  const [selectedOrderForBilling, setSelectedOrderForBilling] = useState<OrderRecord | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [billingPaymentInput, setBillingPaymentInput] = useState({ cashAmount: '', bankAmount: '' });
  const [editBillingPaymentInput, setEditBillingPaymentInput] = useState({ cashAmount: '', bankAmount: '' });
  const [invoiceAmount, setInvoiceAmount] = useState('');
  const [orderReferenceAmount, setOrderReferenceAmount] = useState<number>(0);
  const [invoicePdfUrl, setInvoicePdfUrl] = useState('');
  const [invoiceFileName, setInvoiceFileName] = useState('');

  const [isSplitDelivery, setIsSplitDelivery] = useState(false);
  const [splitQuantity, setSplitQuantity] = useState('');
  const [billingSubmitting, setBillingSubmitting] = useState(false);
  const [billingSuccessMessage, setBillingSuccessMessage] = useState('');
  const [billingErrorMessage, setBillingErrorMessage] = useState('');
  const uploadInvoicePdf = (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setBillingErrorMessage('Please upload a PDF invoice file.');
      return;
    }
    setBillingErrorMessage('');
    setInvoiceFileName(file.name);
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch('/api/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dataUrl: reader.result, name: 'inv_' + Date.now() + '_' + file.name }) });
        const data = await res.json();
        setInvoicePdfUrl(data.url || (reader.result as string));
      } catch { setInvoicePdfUrl(reader.result as string); }
    };
    reader.readAsDataURL(file);
  };
  const [billingMismatchPrompt, setBillingMismatchPrompt] = useState<{ expectedPiAmount: number; finalInvoiceAmount: number; difference: number; splitDelivery?: boolean; paymentComparison?: { cash: { expected: number; actual: number }; bank: { expected: number; actual: number } }; cashPlusBankTotal?: number; splitRoundingDifference?: number; cashAmount?: number; bankAmount?: number } | null>(null);
  const [forceBillingSave, setForceBillingSave] = useState(false);
  const [showAllBillingInstructions, setShowAllBillingInstructions] = useState(false);

  // Tab 5: PI Revision Chain Drawer
  const [viewingRevisionOrder, setViewingRevisionOrder] = useState<OrderRecord | null>(null);
  const [revisionHistoryLoadingOrderId, setRevisionHistoryLoadingOrderId] = useState<string | null>(null);

  const openOrderRevisionHistory = async (order: OrderRecord) => {
    setRevisionHistoryLoadingOrderId(order.id);
    try {
      const response = await fetch(`/api/orders/${encodeURIComponent(order.id)}`);
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || 'Unable to load PI revision history.');
      setViewingRevisionOrder(payload.order || payload);
    } catch (error: any) {
      alert(error?.message || 'Unable to load PI revision history.');
    } finally {
      setRevisionHistoryLoadingOrderId(null);
    }
  };

  // Tab 6: Stock JV History State
  const [jvHistoryList, setJvHistoryList] = useDashboardSnapshotState<StockJvRecord[]>('accounting:stock-jv-history', []);
  const [finishedStockHistoryList, setFinishedStockHistoryList] = useDashboardSnapshotState<StockJvRecord[]>('accounting:finished-stock-jv-history', []);
  const [pcbMountingJournals, setPcbMountingJournals] = useState<any[]>([]);
  const [pendingPcbMountingJournals, setPendingPcbMountingJournals] = useState<any[]>([]);
  const [pendingInquiryPiRecords, setPendingInquiryPiRecords] = useState<EnquiryRecord[]>([]);
  const [pendingInquiryPiCursor, setPendingInquiryPiCursor] = useState<string | null>(null);
  const [pendingInquiryPiHasMore, setPendingInquiryPiHasMore] = useState(false);
  const [loadingMorePendingInquiryPis, setLoadingMorePendingInquiryPis] = useState(false);
  const [pendingInquiryPiLoadError, setPendingInquiryPiLoadError] = useState('');
  const [pcbMountingItems, setPcbMountingItems] = useState<any[]>([]);
  const [pcbMountingSmdItems, setPcbMountingSmdItems] = useState<any[]>([]);
  const [pendingPcbReturnCount, setPendingPcbReturnCount] = useState(0);
  const [inquiryPiCursor, setInquiryPiCursor] = useState<string | null>(null);
  const [inquiryPiHasMore, setInquiryPiHasMore] = useState(false);
  const [inquiryPiTotal, setInquiryPiTotal] = useState(0);
  const [inquiryPiPendingTotal, setInquiryPiPendingTotal] = useState(0);
  const [inquiryPiDoneTotal, setInquiryPiDoneTotal] = useState(0);
  const [stockJvCursor, setStockJvCursor] = useState<string | null>(null);
  const [stockJvHasMore, setStockJvHasMore] = useState(false);
  const [stockJvTotal, setStockJvTotal] = useState(0);
  const [finishedStockJvCursor, setFinishedStockJvCursor] = useState<string | null>(null);
  const [finishedStockJvHasMore, setFinishedStockJvHasMore] = useState(false);
  const [finishedStockJvTotal, setFinishedStockJvTotal] = useState(0);
  const [mountPcbHistoryCursor, setMountPcbHistoryCursor] = useState<string | null>(null);
  const [mountPcbHistoryHasMore, setMountPcbHistoryHasMore] = useState(false);
  const [mountPcbHistoryTotal, setMountPcbHistoryTotal] = useState(0);
  const [loadingAccountingHistory, setLoadingAccountingHistory] = useState(false);
  const [postingPcbMountingJournalId, setPostingPcbMountingJournalId] = useState('');
  const [pcbMountingJournalMessage, setPcbMountingJournalMessage] = useState('');
  const [jvHistoryLoading, setJvHistoryLoading] = useState(false);
  const [jvModelFilter, setJvModelFilter] = useState('');
  const [selectedJvForVoucher, setSelectedJvForVoucher] = useState<StockJvRecord | null>(null);

  const resolveStockJvInstructionAuthor = (jv: StockJvRecord, stage: 'PRODUCTION_STOCK_CHECK' | 'FINISHED_STOCK_CHANGE') => {
    const sourceOrder = orders.find(order =>
      order.id === jv.orderId || order.masterOrderId === jv.masterOrderId
    );
    const isFinishedChange = stage === 'FINISHED_STOCK_CHANGE';
    const instruction = isFinishedChange ? jv.finishedStockChangeNotes : jv.productionRequisitionNotes;
    const savedAuthor = isFinishedChange ? jv.finishedStockChangeNoteBy : jv.productionRequisitionNoteBy;
    const orderAuthor = isFinishedChange
      ? (sourceOrder as any)?.finishedStockChangeNoteBy || (sourceOrder as any)?.finishedStockChangeRequest?.requestedBy
      : (sourceOrder as any)?.productionRequisitionNoteBy;
    const candidates = [savedAuthor, orderAuthor].map(value => String(value || '').trim()).filter(Boolean);
    const author = candidates.find(value => !/^(unknown|legacy record|not recorded.*|system|production manager|accounting department)$/i.test(value));
    return author || getInstructionAuthor(sourceOrder, instruction, stage) || 'Legacy record';
  };

  // Tab 7: Billing Detail History & Edit Modal State
  const [editingBillingOrder, setEditingBillingOrder] = useState<OrderRecord | null>(null);
  const [editInvoiceNumber, setEditInvoiceNumber] = useState('');
  const [editInvoiceAmount, setEditInvoiceAmount] = useState('');
  const [editInvoicePdfUrl, setEditInvoicePdfUrl] = useState('');
  const [editInvoiceFileName, setEditInvoiceFileName] = useState('');
  const [optimizingEditInvoice, setOptimizingEditInvoice] = useState(false);
  const [editInvoiceDate, setEditInvoiceDate] = useState('');
  const [editBillingNotes, setEditBillingNotes] = useState('');
  const [editBillingSubmitting, setEditBillingSubmitting] = useState(false);
  const [editBillingErrorMessage, setEditBillingErrorMessage] = useState('');
  const [editBillingSuccessMessage, setEditBillingSuccessMessage] = useState('');
  const [editBillingMismatchPrompt, setEditBillingMismatchPrompt] = useState<{ expectedPiAmount: number; finalInvoiceAmount: number; difference: number; paymentComparison?: { cash: { expected: number; actual: number }; bank: { expected: number; actual: number } }; cashPlusBankTotal?: number; splitRoundingDifference?: number; cashAmount?: number; bankAmount?: number } | null>(null);
  const [forceEditBillingSave, setForceEditBillingSave] = useState(false);

  // General Order Inspect Modal
  const [inspectingOrder, setInspectingOrder] = useState<OrderRecord | null>(null);

  const fetchAccountingOrderMutation = async (url: string, orderId: string, init: RequestInit) => {
    const order = orders.find(candidate => candidate.id === orderId || candidate.masterOrderId === orderId);
    const makeVersionedInit = (version?: number): RequestInit => {
      const next = { ...init, headers: { ...(init.headers as Record<string, string> || {}) } };
      if (typeof init.body === 'string' && version) {
        try {
          const body = JSON.parse(init.body);
          body.version = version;
          next.body = JSON.stringify(body);
        } catch { /* Leave non-JSON request bodies unchanged. */ }
      }
      return next;
    };
    const response = await fetchOrderWrite(url, makeVersionedInit(order?.version));
    const payload = await response.json().catch(() => ({}));
    if (response.status === 409 && payload.code === 'ORDER_VERSION_CONFLICT' && payload.order) {
      const latestOrder = payload.order;
      const currentVersion = Number(payload.currentVersion ?? latestOrder.version);
      setOrders(current => current.map(candidate => candidate.id === orderId || candidate.masterOrderId === orderId
        ? { ...candidate, ...latestOrder, version: currentVersion } : candidate));
    }
    return { response, payload };
  };

  const fetchOrdersWithRetry = (url: string, signal?: AbortSignal): Promise<Response> =>
    fetchReadWithRetry(url, { signal });

  const loadData = async (isSilent = false) => {
    const requestSequence = ++ordersRequestSequenceRef.current;
    accountingRequestRef.current?.abort();
    const controller = new AbortController();
    accountingRequestRef.current = controller;
    const { signal } = controller;
    const month = orderMonthRef.current;
    const search = searchQueryRef.current.trim();
    const query = encodeURIComponent(search);
    const isCurrent = () => !signal.aborted && requestSequence === ordersRequestSequenceRef.current
      && month === orderMonthRef.current && search === searchQueryRef.current.trim();
    if (!isSilent) setLoading(true);

    const settle = (request: Promise<Response>): Promise<PromiseSettledResult<Response>> =>
      request.then(value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason }));

    let fetchedOrderTotal: number | undefined;
    let fetchedInquiryTotal: number | undefined;
    const tab = activeNavTabRef.current;
    const preservePendingInquiryPisForQuery = tab !== 'inquiry_pi';
    const pendingInquiryPisResultPromise = preservePendingInquiryPisForQuery
      ? Promise.resolve(null)
      : (async () => {
          const params = new URLSearchParams({ status: 'pending', limit: '50', q: search });
          const response = await fetch(`/api/crm/inquiry-pis?${params.toString()}`, { signal });
          if (!response.ok) throw new Error(`Inquiry PI pending request failed (HTTP ${response.status}).`);
          const payload = await response.json();
          return {
            records: Array.isArray(payload) ? payload : payload.records || [],
            pendingTotal: Number(payload.pendingTotal ?? payload.totalMatches ?? payload.records?.length ?? 0),
            nextCursor: payload.nextCursor ? String(payload.nextCursor) : null,
            hasMore: Boolean(payload.hasMore)
          };
        })().then(payload => {
          if (!isCurrent()) return;
          setLoadedFeeds(current => ({ ...current, inquiryPending: true }));
          setPendingInquiryPiRecords(payload.records.filter((entry: any) =>
            entry.inquiryPiRequired && entry.status !== 'converted' && !entry.wonOrderId &&
            ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').toUpperCase())
          ));
          setInquiryPiPendingTotal(payload.pendingTotal);
          setPendingInquiryPiCursor(payload.nextCursor);
          setPendingInquiryPiHasMore(payload.hasMore);
          setPendingInquiryPiLoadError('');
          inquiryPiLoadedQueryRef.current = search;
        }).catch(error => {
          if (isCurrent()) console.warn('Inquiry PI pending fetch warning in accounting:', error);
        });
    const historyTab = ['pi_revisions', 'billing_history', 'delivery_with_bill'].includes(tab) ? `&accountingHistoryTab=${tab}` : '';
    const ordersResultPromise = settle(fetchOrdersWithRetry(`/api/orders?window=initial&queueScope=accounting&limit=20&pendingFirst=1&piHistoryMonth=${month}&month=${month}&orderMonth=${month}&q=${query}${historyTab}`, signal)).then(async ordersResult => {
      if (!isCurrent()) return;
      if (ordersResult.status === 'fulfilled' && ordersResult.value.ok) {
        try {
          const payload = await ordersResult.value.json();
          if (!isCurrent()) return;
          const data = Array.isArray(payload) ? payload : payload.orders || [];
          if (!payload.accountingOrderCounts) throw new Error('The order response did not contain queue totals.');
          setLoadedFeeds(current => current.orders ? current : { ...current, orders: true });
          setLoadedOrderMonth(month);
          setHasOlderOrders(Boolean(payload.hasMore));
          setOlderOrdersCursor(payload.nextCursor || null);
          fetchedOrderTotal = Number(payload.totalMatches ?? data.length);
          setTotalOrderCount(fetchedOrderTotal);
          if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
          if (payload.accountingOrderCounts) setAccountingOrderCounts(payload.accountingOrderCounts);
          if (Array.isArray(data)) {
            // Reset the cursor on refresh; pending orders are included before paged history.
            setOrders(data);
            setOrdersFeedError('');
            setOrdersLastSuccessfulRefresh(new Date().toISOString());
          }
        } catch (err) {
          if (!isCurrent()) return;
          console.warn('Orders response warning in accounting:', err);
          setOrdersFeedError('Accounting orders could not be read. Retry the request.');
        }
      } else {
        const status = ordersResult.status === 'fulfilled' ? ordersResult.value.status : 0;
        console.warn('Orders fetch warning in accounting:', ordersResult.status === 'rejected' ? ordersResult.reason : status);
        setOrdersFeedError(`Accounting orders could not be read${status ? ` (HTTP ${status})` : ' because the network request failed'}. Retry the request.`);
      }

    }).finally(() => {
      if (requestSequence === ordersRequestSequenceRef.current) setLoading(false);
    });

    const inquiriesResultPromise = (tab === 'inquiry_pi_revisions') ? settle(fetch(`/api/crm/inquiry-pis?status=done&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async inquiriesResult => {
      if (!isCurrent()) return;
      if (inquiriesResult.status === 'fulfilled' && inquiriesResult.value.ok) {
        try {
          const payload = await inquiriesResult.value.json();
          if (!isCurrent()) return;
          const data = Array.isArray(payload) ? payload : payload.records || [];
          if (Array.isArray(data)) {
            setLoadedFeeds(current => current.inquiries ? current : { ...current, inquiries: true });
            const isPendingInquiryPi = (entry: any) => entry.status !== 'converted' && !entry.wonOrderId &&
              ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').toUpperCase());
            setInquiryPis(data.filter((entry: any) => !isPendingInquiryPi(entry)));

            setInquiryPiCursor(payload.nextCursor || null);
            setInquiryPiHasMore(Boolean(payload.hasMore));
            fetchedInquiryTotal = Number(payload.totalMatches ?? data.length);
            setInquiryPiTotal(fetchedInquiryTotal);

            setInquiryPiDoneTotal(Number(payload.doneTotal ?? 0));
          }
        } catch (err) { if (!signal.aborted) console.warn('Inquiry PIs response warning in accounting:', err); }
      } else if (inquiriesResult.status === 'rejected') {
        if (!signal.aborted) console.warn('Inquiry PIs fetch warning in accounting:', inquiriesResult.reason);
      }
    }) : Promise.resolve();

    const stockJvResultPromise = (tab === 'jv_history') ? settle(fetch(`/api/accounting/stock-jv-history?recordType=MATERIAL_ISSUE&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async stockJvResult => {
      if (!isCurrent()) return;
      if (stockJvResult.status === 'fulfilled' && stockJvResult.value.ok) {
        try {
          const payload = await stockJvResult.value.json();
          if (!isCurrent()) return;
          const data = Array.isArray(payload) ? payload : payload.records || [];
          if (Array.isArray(data)) {
            setLoadedFeeds(current => current.material ? current : { ...current, material: true });
            setJvHistoryList(data);
            setStockJvCursor(payload.nextCursor || null);
            setStockJvHasMore(Boolean(payload.hasMore));
            setStockJvTotal(Number(payload.totalMatches ?? data.length));
          }
        } catch (err) { if (!signal.aborted) console.warn('Stock JV history response warning in accounting:', err); }
      } else if (stockJvResult.status === 'rejected') {
        if (!signal.aborted) console.warn('Stock JV history fetch warning in accounting:', stockJvResult.reason);
      }
    }) : Promise.resolve();

    const finishedStockHistoryResultPromise = (tab === 'finished_stock_history') ? settle(fetch(`/api/accounting/stock-jv-history?recordType=FINISHED_STOCK&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async finishedStockHistoryResult => {
      if (!isCurrent()) return;
      if (finishedStockHistoryResult.status === 'fulfilled' && finishedStockHistoryResult.value.ok) {
        try {
          const payload = await finishedStockHistoryResult.value.json();
          if (!isCurrent()) return;
          const data = Array.isArray(payload) ? payload : payload.records || [];
          if (Array.isArray(data)) {
            setLoadedFeeds(current => current.finished ? current : { ...current, finished: true });
            setFinishedStockHistoryList(data);
            setFinishedStockJvCursor(payload.nextCursor || null);
            setFinishedStockJvHasMore(Boolean(payload.hasMore));
            setFinishedStockJvTotal(Number(payload.totalMatches ?? data.length));
          }
        } catch (err) { if (!signal.aborted) console.warn('Finished stock JV history response warning in accounting:', err); }
      } else if (finishedStockHistoryResult.status === 'rejected') {
        if (!signal.aborted) console.warn('Finished stock JV history fetch warning in accounting:', finishedStockHistoryResult.reason);
      }
    }) : Promise.resolve();

    const mountingResultPromise = (tab === 'pcb_mount_pending' || tab === 'pcb_mount_history') ? settle(fetch(`/api/accounting/mounting-pcb?limit=20&stockJournalHistoryMonth=${month}&stockJournalHistoryOnly=${tab === 'pcb_mount_history' && pcbJournalLoadedQueryRef.current === search ? '1' : '0'}&q=${query}`, { signal })).then(async mountingResult => {
      if (!isCurrent()) return;
      if (mountingResult.status === 'fulfilled' && mountingResult.value.ok) {
        try {
          const data = await mountingResult.value.json();
          if (!isCurrent()) return;
          if (Array.isArray(data.mountingPcbStockJournals)) {
            const incomingJournals = data.mountingPcbStockJournals;
            const pendingJournals = incomingJournals.filter((journal: any) => journal.status === 'PENDING' || journal.status === 'REVERSAL_PENDING');
            const monthHistory = incomingJournals.filter((journal: any) => journal.status !== 'PENDING' && journal.status !== 'REVERSAL_PENDING');
            const preservePendingPcbJournals = tab === 'pcb_mount_history' && pcbJournalLoadedQueryRef.current === search;
            if (!preservePendingPcbJournals) setPendingPcbMountingJournals(pendingJournals);
            setPcbMountingJournals(current => {
              const pendingById = new Map<string, any>();
              if (preservePendingPcbJournals) {
                current.filter((journal: any) => journal.status === 'PENDING' || journal.status === 'REVERSAL_PENDING')
                  .forEach((journal: any) => pendingById.set(String(journal.id), journal));
              }
              if (!preservePendingPcbJournals) pendingJournals.forEach((journal: any) => pendingById.set(String(journal.id), journal));
              return [...pendingById.values(), ...monthHistory];
            });
            pcbJournalLoadedQueryRef.current = search;
          }
          if (Array.isArray(data.items)) setPcbMountingItems(data.items);
          if (Array.isArray(data.smdItems)) setPcbMountingSmdItems(data.smdItems);
          if (typeof data.pendingReturnSubmissionCount === 'number') setPendingPcbReturnCount(data.pendingReturnSubmissionCount);
          else if (Array.isArray(data.returnSubmissions)) setPendingPcbReturnCount(data.returnSubmissions.filter((row: any) => row.status === 'SUBMITTED').length);
          setLoadedFeeds(current => current.pcb ? current : { ...current, pcb: true });
          const stockPage = data.pagination?.stockJournal;
          setMountPcbHistoryCursor(stockPage?.nextCursor || null);
          setMountPcbHistoryHasMore(Boolean(stockPage?.hasMore));
          setMountPcbHistoryTotal(Number(data.mountingPcbStockJournalHistoryTotal ?? stockPage?.totalMatches ?? 0));
        } catch (err) { if (!signal.aborted) console.warn('PCB mounting response warning in accounting:', err); }
      } else if (mountingResult.status === 'rejected') {
        if (!signal.aborted) console.warn('PCB mounting fetch warning in accounting:', mountingResult.reason);
      }
    }) : Promise.resolve();

    await Promise.all([ordersResultPromise, inquiriesResultPromise, pendingInquiryPisResultPromise]);
    if (isCurrent() && fetchedOrderTotal !== undefined && fetchedInquiryTotal !== undefined) {
      const totalIncomingCount = fetchedOrderTotal + fetchedInquiryTotal;
      if (hasInitializedRef.current && prevIncomingCountRef.current !== null && totalIncomingCount > prevIncomingCountRef.current) {
        playIncomingChime();
        setIncomingBanner('💰 New Billing / PI Request Received!');
        setTimeout(() => setIncomingBanner(null), 6000);
      }
      prevIncomingCountRef.current = totalIncomingCount;
      hasInitializedRef.current = true;
    }
    await Promise.all([stockJvResultPromise, finishedStockHistoryResultPromise, mountingResultPromise]);
  };

  const loadMorePendingInquiryPis = async () => {
    if (!pendingInquiryPiHasMore || !pendingInquiryPiCursor || loadingMorePendingInquiryPis) return;
    const requestSearch = searchQueryRef.current.trim();
    const requestCursor = pendingInquiryPiCursor;
    setLoadingMorePendingInquiryPis(true);
    setPendingInquiryPiLoadError('');
    try {
      const params = new URLSearchParams({ status: 'pending', limit: '50', q: requestSearch, cursor: requestCursor });
      const response = await fetch(`/api/crm/inquiry-pis?${params.toString()}`);
      if (!response.ok) throw new Error(`Inquiry PI page could not be loaded (HTTP ${response.status}).`);
      const payload = await response.json();
      if (requestSearch !== searchQueryRef.current.trim()) return;
      const page: EnquiryRecord[] = Array.isArray(payload) ? payload : payload.records || [];
      setPendingInquiryPiRecords(current => {
        const ids = new Set(current.map(record => record.id));
        return [...current, ...page.filter(record => !ids.has(record.id)).filter((entry: any) =>
          entry.inquiryPiRequired && entry.status !== 'converted' && !entry.wonOrderId &&
          ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').toUpperCase())
        )];
      });
      setInquiryPiPendingTotal(Number(payload.pendingTotal ?? inquiryPiPendingTotal));
      setPendingInquiryPiCursor(payload.nextCursor ? String(payload.nextCursor) : null);
      setPendingInquiryPiHasMore(Boolean(payload.hasMore));
    } catch (error: any) {
      setPendingInquiryPiLoadError(error?.message || 'Inquiry PI page could not be loaded.');
    } finally {
      setLoadingMorePendingInquiryPis(false);
    }
  };

  const loadNextAccountingHistoryPage = async (): Promise<boolean> => {
    if (loadingAccountingHistory) return false;
    setLoadingAccountingHistory(true);
    try {
      const requests: Array<{ kind: 'inquiry' | 'stock-jv' | 'finished-stock-jv' | 'pcb'; promise: Promise<Response> }> = [];
      if (activeNavTab === 'inquiry_pi_revisions' && inquiryPiHasMore && inquiryPiCursor) requests.push({ kind: 'inquiry', promise: fetch(`/api/crm/inquiry-pis?status=done&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(inquiryPiCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      if (activeNavTab === 'jv_history' && stockJvHasMore && stockJvCursor) requests.push({ kind: 'stock-jv', promise: fetch(`/api/accounting/stock-jv-history?recordType=MATERIAL_ISSUE&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(stockJvCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      if (activeNavTab === 'finished_stock_history' && finishedStockJvHasMore && finishedStockJvCursor) requests.push({ kind: 'finished-stock-jv', promise: fetch(`/api/accounting/stock-jv-history?recordType=FINISHED_STOCK&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(finishedStockJvCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      if (activeNavTab === 'pcb_mount_history' && mountPcbHistoryHasMore && mountPcbHistoryCursor) requests.push({ kind: 'pcb', promise: fetch(`/api/accounting/mounting-pcb?limit=20&stockJournalHistoryMonth=${orderMonth}&stockJournalCursor=${encodeURIComponent(mountPcbHistoryCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      const results = await Promise.allSettled(requests.map(request => request.promise));
      let loadedAnyPage = false;
      for (let index = 0; index < results.length; index += 1) {
        const result = results[index];
        if (result.status !== 'fulfilled' || !result.value.ok) continue;
        loadedAnyPage = true;
        const payload = await result.value.json();
        if (orderMonthRef.current !== orderMonth || searchQueryRef.current !== searchQuery) return false;
        const kind = requests[index].kind;
        if (kind === 'inquiry') {
          const page = Array.isArray(payload) ? payload : payload.records || [];
          setInquiryPis(current => [...current, ...page.filter((row: any) => !current.some(existing => existing.id === row.id))]);
          setInquiryPiCursor(payload.nextCursor || null);
          setInquiryPiHasMore(Boolean(payload.hasMore));
          setInquiryPiTotal(Number(payload.totalMatches ?? inquiryPiTotal));
          setInquiryPiPendingTotal(Number(payload.pendingTotal ?? inquiryPiPendingTotal));
          setInquiryPiDoneTotal(Number(payload.doneTotal ?? inquiryPiDoneTotal));
        } else if (kind === 'stock-jv') {
          const page = Array.isArray(payload) ? payload : payload.records || [];
          setJvHistoryList(current => [...current, ...page.filter((row: any) => !current.some(existing => existing.id === row.id))]);
          setStockJvCursor(payload.nextCursor || null);
          setStockJvHasMore(Boolean(payload.hasMore));
          setStockJvTotal(Number(payload.totalMatches ?? stockJvTotal));
        } else if (kind === 'finished-stock-jv') {
          const page = Array.isArray(payload) ? payload : payload.records || [];
          setFinishedStockHistoryList(current => [...current, ...page.filter((row: any) => !current.some(existing => existing.id === row.id))]);
          setFinishedStockJvCursor(payload.nextCursor || null);
          setFinishedStockJvHasMore(Boolean(payload.hasMore));
          setFinishedStockJvTotal(Number(payload.totalMatches ?? finishedStockJvTotal));
        } else {
          const page = payload.mountingPcbStockJournals || [];
          setPcbMountingJournals(current => [...current, ...page.filter((row: any) => !current.some(existing => existing.id === row.id))]);
          const stockPage = payload.pagination?.stockJournal;
          setMountPcbHistoryCursor(stockPage?.nextCursor || null);
          setMountPcbHistoryHasMore(Boolean(stockPage?.hasMore));
          setMountPcbHistoryTotal(Number(payload.mountingPcbStockJournalHistoryTotal ?? stockPage?.totalMatches ?? mountPcbHistoryTotal));
        }
      }
      return loadedAnyPage;
    } catch (error) {
      console.warn('Unable to load the next accounting history page:', error);
      return false;
    } finally {
      setLoadingAccountingHistory(false);
    }
  };

  const acknowledgePcbMountingReversal = async (journal: any) => {
    if (!window.confirm('Confirm that the posted stock entry for deleted voucher ' + journal.sourceVoucherNo + ' was checked and removed or reversed in your stock system?')) return;
    setPostingPcbMountingJournalId(String(journal.id));
    setPcbMountingJournalMessage('');
    try {
      const response = await fetch(`/api/accounting/mounting-pcb/stock-journals/${encodeURIComponent(journal.id)}/acknowledge-reversal`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verified: true })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) throw new Error(payload.error || 'Could not confirm the PCB mounting stock correction.');
      setPcbMountingJournals(current => current.map(row => row.id === journal.id ? payload.journal : row));
      setPendingPcbMountingJournals(current => current.filter(row => String(row.id) !== String(journal.id)));
      setPcbMountingJournalMessage(`Deleted voucher ${journal.sourceVoucherNo} stock correction was acknowledged and retained in history.`);
    } catch (error: any) {
      setPcbMountingJournalMessage(error?.message || 'Could not confirm the PCB mounting stock correction.');
    } finally {
      setPostingPcbMountingJournalId('');
    }
  };

  const postPcbMountingJournal = async (journal: any) => {
    setPostingPcbMountingJournalId(String(journal.id));
    setPcbMountingJournalMessage('');
    try {
      const response = await fetch(`/api/accounting/mounting-pcb/stock-journals/${encodeURIComponent(journal.id)}/post`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) throw new Error(payload.error || 'Could not post the PCB mounting stock journal.');
      setPcbMountingJournals(current => current.map(row => row.id === journal.id ? payload.journal : row));
      setPendingPcbMountingJournals(current => current.filter(row => String(row.id) !== String(journal.id)));
      setPcbMountingJournalMessage(`PCB mounting journal ${journal.sourceVoucherNo} posted to History.`);
    } catch (error: any) {
      setPcbMountingJournalMessage(error?.message || 'Could not post the PCB mounting stock journal.');
    } finally {
      setPostingPcbMountingJournalId('');
    }
  };

  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!hasOlderOrders) return false;
    if (loadingOlderOrders) return null;
    const requestSequence = ordersRequestSequenceRef.current;
    setLoadingOlderOrders(true);
    try {
      const params = new URLSearchParams({ window: 'older', queueScope: 'accounting', limit: '20', pendingFirst: '1', piHistoryMonth: orderMonth, month: orderMonth, orderMonth, q: searchQuery.trim() });
      if (['pi_revisions', 'billing_history', 'delivery_with_bill'].includes(activeNavTab)) params.set('accountingHistoryTab', activeNavTab);
      if (olderOrdersCursor) params.set('cursor', olderOrdersCursor);
      const res = await fetchOrdersWithRetry(`/api/orders?${params.toString()}`);
      if (!res.ok) {
        setOrdersFeedError(`Accounting orders could not be read (HTTP ${res.status}). Retry the request.`);
        return res.status >= 500 ? null : false;
      }
      const payload = await res.json();
      if (requestSequence !== ordersRequestSequenceRef.current) return true;
      const page: OrderRecord[] = Array.isArray(payload) ? payload : payload.orders || [];
      setOrders(current => {
        const ids = new Set(current.map(order => order.id));
        return [...current, ...page.filter(order => !ids.has(order.id))];
      });
      setOrdersFeedError('');
      setOrdersLastSuccessfulRefresh(new Date().toISOString());
      const hasMore = Boolean(payload.hasMore);
      setHasOlderOrders(hasMore);
      setOlderOrdersCursor(payload.nextCursor || null);
      setTotalOrderCount(Number(payload.totalMatches ?? totalOrderCount));
      if (payload.factoryOrderCounts) setFactoryOrderCounts(payload.factoryOrderCounts);
      if (payload.accountingOrderCounts) setAccountingOrderCounts(payload.accountingOrderCounts);
      return hasMore;
    } catch (error) {
      console.warn('Unable to load older accounting order history:', error);
      setOrdersFeedError('Accounting orders could not be read because of a network error. Retry the request.');
      return null;
    } finally {
      setLoadingOlderOrders(false);
    }
  };

  useEffect(() => {
    const stopRefreshListener = onAppDataRefresh(() => { void loadData(true); });
    const stopBackgroundRefresh = registerBackgroundRefresh(() => loadData(true), 30000);
    return () => {
      stopRefreshListener();
      stopBackgroundRefresh();
      accountingRequestRef.current?.abort();
    };
  }, []);

  // Load supplementary feeds only for the selected tab. The orders response
  // supplies shared queue counts; unvisited feed counts remain unknown.
  useEffect(() => {
    void loadData();
  }, [activeNavTab]);

  const searchReloadInitializedRef = useRef(false);
  useEffect(() => {
    if (!searchReloadInitializedRef.current) {
      searchReloadInitializedRef.current = true;
      return;
    }
    const timer = window.setTimeout(() => { void loadData(true); }, 250);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const handleSyncData = async () => {
    setSyncing(true);
    await loadData();
    setSyncing(false);
  };

  // Helper file upload to local stream proxy /api/upload
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, onUploaded: (url: string, name: string) => void) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.type.startsWith('image/')) {
        const compressed = await compressImageFile(file, { preset: 'document', maxDimension: 2560, quality: 0.86 });
        const thumbnail = await compressImageFile(file, { maxDimension: 320, quality: 0.72, targetMaxBytes: 80 * 1024 });
        const res = await fetch('/api/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: compressed.dataUrl, thumbnailDataUrl: thumbnail.dataUrl, name: file.name })
        });
        const d = await res.json();
        if (d.url) onUploaded(d.url, file.name);
        return;
      }

      // Non-image document (PDF, etc.)
      const reader = new FileReader();
      reader.onload = async () => {
        if (reader.result) {
          const res = await fetch('/api/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ dataUrl: reader.result, name: file.name })
          });
          const d = await res.json();
          if (d.url) onUploaded(d.url, file.name);
        }
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      alert('Error uploading document: ' + (err.message || 'Network error'));
    }
  };

  // Work queues always include every month; pagination controls the number loaded.
  const allOrdersForQueues = sortOrdersUniversally(orders.slice(), orderSortOption);
  const allInquiryPisForQueues = inquiryPis.slice().sort(sortByNewestFirst);

  // Dataset calculations (Converted/Won inquiries move to Order PI and are excluded from Inquiry PI Pending)
  const pendingInquiryPis = pendingInquiryPiRecords.filter(i => 
    i.inquiryPiRequired && 
    i.status !== 'converted' &&
    !i.wonOrderId &&
    (i.inquiryPiStatus === 'PENDING' || !i.inquiryPiStatus || i.inquiryPiStatus === 'NONE' || i.inquiryPiStatus === 'REJECTED')
  );
  const doneInquiryPis = allInquiryPisForQueues.filter(i =>
    i.inquiryPiRequired && hasInquiryPiInMonth(i, orderMonth)
  );
  
  const getPiRevisionCount = (order: OrderRecord) =>
    Math.max(Number((order as any).piRevisionCount) || 0, Array.isArray(order.piRevisions) ? order.piRevisions.length : 0);

  const orderPiPendingOrders = allOrdersForQueues.filter(isAccountingOrderPiPending);

  const stockJvPendingOrders = allOrdersForQueues.filter(isAccountingStockJournalPending);

  const finishedStockChangePendingOrders = allOrdersForQueues.filter(isAccountingFinishedStockChangePending);



  const billingPendingOrders = allOrdersForQueues.filter(isAccountingBillingPending);

  const completedBillingOrders = allOrdersForQueues.filter(order => isAccountingBillingHistory(order) && getYearMonth(order) === orderMonth);

  const ordersWithRevisions = allOrdersForQueues.filter(order => isAccountingOrderPiRevision(order) &&
    (hasOrderPiInMonth(order, orderMonth) || (order as any).accountingPiHistoryMonth === orderMonth));

  // Summary badges count all months, while the order list starts with a recent
  // page. Load older pages on demand until this pending queue is fully visible.


  const deliveryWithoutBillOrders = allOrdersForQueues.filter(isAccountingDispatchWithoutBill);
  const deliveryWithBillOrders = allOrdersForQueues.filter(order => isAccountingDispatchWithBillInMonth(order, orderMonth));
  const dispatchOrders = [...deliveryWithoutBillOrders, ...deliveryWithBillOrders];
  const deliveryWithoutBillLoadedCount = deliveryWithoutBillOrders.length;
  const deliveryWithBillLoadedCount = deliveryWithBillOrders.length;
  const visibleDeliveryOrders = activeNavTab === 'delivery_with_bill' ? deliveryWithBillOrders : deliveryWithoutBillOrders;
  const postedPcbMountCount = pcbMountingJournals.filter(row => ['POSTED', 'REVERSED', 'CANCELLED'].includes(row.status)).length;
  const deliveryWithoutBillTotal = accountingOrderCounts.dispatch > 0
    ? (accountingOrderCounts.dispatchWithoutBill ?? deliveryWithoutBillLoadedCount)
    : deliveryWithoutBillLoadedCount;
  const deliveryWithBillTotal = accountingOrderCounts.dispatch > 0
    ? (accountingOrderCounts.dispatchWithBill ?? deliveryWithBillLoadedCount)
    : deliveryWithBillLoadedCount;


  const activeOrderQueueCount =
    activeNavTab === 'order_pi' ? accountingOrderCounts.orderPiPending :
    activeNavTab === 'stock_jv' ? accountingOrderCounts.stockJvPending :
    activeNavTab === 'finished_stock_change' ? accountingOrderCounts.finishedStockChangePending :
    activeNavTab === 'billing' ? accountingOrderCounts.billingPending :
    activeNavTab === 'billing_history' ? accountingOrderCounts.billingHistory :
    activeNavTab === 'pi_revisions' ? accountingOrderCounts.piRevisions :
    activeNavTab === 'delivery_without_bill' ? (accountingOrderCounts.dispatchWithoutBill ?? deliveryWithoutBillTotal) :
    activeNavTab === 'delivery_with_bill' ? (accountingOrderCounts.dispatchWithBill ?? deliveryWithBillTotal) :
    activeNavTab === 'delivery_dispatch' ? accountingOrderCounts.dispatch : 0;
  const activeOrderQueueVisibleCount =
    activeNavTab === 'order_pi' ? orderPiPendingOrders.length :
    activeNavTab === 'stock_jv' ? stockJvPendingOrders.length :
    activeNavTab === 'finished_stock_change' ? finishedStockChangePendingOrders.length :
    activeNavTab === 'billing' ? billingPendingOrders.length :
    activeNavTab === 'billing_history' ? completedBillingOrders.length :
    activeNavTab === 'pi_revisions' ? ordersWithRevisions.length :
    activeNavTab === 'delivery_without_bill' ? deliveryWithoutBillLoadedCount :
    activeNavTab === 'delivery_with_bill' ? deliveryWithBillLoadedCount :
    activeNavTab === 'delivery_dispatch' ? dispatchOrders.length : 0;
  useEnsureQueueRows({
    queueKey: `accounting:${activeNavTab}`,
    expectedCount: ['billing_history', 'delivery_with_bill', 'pi_revisions'].includes(activeNavTab) ? 0 : activeOrderQueueCount,
    visibleCount: activeOrderQueueVisibleCount,
    hasMore: hasOlderOrders,
    loadingMore: loadingOlderOrders,
    searchActive: Boolean(searchQuery.trim()),
    loadMore: loadOlderOrders
  });
  useEnsureQueueRows({
    queueKey: `accounting:stock-history:${activeNavTab}`,
    expectedCount: 0,
    visibleCount: activeNavTab === 'jv_history' ? jvHistoryList.length : activeNavTab === 'finished_stock_history' ? finishedStockHistoryList.length : 0,
    hasMore: activeNavTab === 'finished_stock_history' ? finishedStockJvHasMore : stockJvHasMore,
    loadingMore: loadingAccountingHistory,
    searchActive: Boolean(searchQuery.trim()),
    loadMore: loadNextAccountingHistoryPage
  });
  useEnsureQueueRows({
    queueKey: `accounting:pcb-history:${activeNavTab}`,
    expectedCount: 0,
    visibleCount: postedPcbMountCount,
    hasMore: mountPcbHistoryHasMore,
    loadingMore: loadingAccountingHistory,
    searchActive: Boolean(searchQuery.trim()),
    loadMore: loadNextAccountingHistoryPage
  });


  useEffect(() => {
    const handleOrderNavigation = (event: Event) => {
      const orderId = (event as CustomEvent<{ orderId?: string }>).detail?.orderId;
      if (!orderId) return;
      const matched = orders.find(order => String(order.id) === String(orderId) || String(order.masterOrderId || '') === String(orderId));
      if (!matched) return;
      if (orderPiPendingOrders.some(order => order.id === matched.id)) setActiveNavTab('order_pi');
      else if (stockJvPendingOrders.some(order => order.id === matched.id)) setActiveNavTab('stock_jv');
      else if (billingPendingOrders.some(order => order.id === matched.id)) setActiveNavTab('billing');
      else if (completedBillingOrders.some(order => order.id === matched.id)) setActiveNavTab('billing_history');
      else if (dispatchOrders.some(order => order.id === matched.id)) setActiveNavTab('delivery_dispatch');
      setSearchQuery('');
      highlightNotificationTarget({ orderId: matched.id, masterOrderId: matched.masterOrderId });
    };
    window.addEventListener('hoc-navigate-order', handleOrderNavigation);
    return () => window.removeEventListener('hoc-navigate-order', handleOrderNavigation);
  }, [orders, orderPiPendingOrders, stockJvPendingOrders, billingPendingOrders, completedBillingOrders, dispatchOrders]);

  // Four top-level accounting stages, with detailed work areas in their subtabs.
  const proformaPendingCount = inquiryPiPendingTotal + accountingOrderCounts.orderPiPending;
  const stockJournalPendingCount = accountingOrderCounts.stockJvPending + accountingOrderCounts.finishedStockChangePending + pendingPcbMountingJournals.length;
  const distributionCards: DistributionCardItem[] = [
    { id: 'proforma_invoice', label: 'Proforma Invoice', compactLabel: 'PI', count: proformaPendingCount, colorClass: 'text-amber-600' },
    { id: 'stock_journal', label: 'Stock Journal', compactLabel: 'Stock', count: stockJournalPendingCount, colorClass: 'text-cyan-600' },
    { id: 'billing_stage', label: 'Billing', compactLabel: 'Billing', count: accountingOrderCounts.billingPending, colorClass: 'text-blue-600' },
    { id: 'delivery_stage', label: 'Delivery & Dispatch', compactLabel: 'Dispatch', count: accountingOrderCounts.dispatch, colorClass: 'text-rose-600' }
  ];

  const navItems: NavItem[] = [
    { id: 'order_search', label: 'Universal Order Search', icon: Search },
    { id: 'proforma_invoice', label: 'Proforma Invoice', icon: FileText, badge: proformaPendingCount || undefined },
    { id: 'bank_details', label: 'Bank Details & QR', icon: Building2 },
    { id: 'stock_journal', label: 'Stock Journal', icon: Boxes, badge: stockJournalPendingCount || undefined },
    { id: 'billing_stage', label: 'Billing', icon: DollarSign, badge: accountingOrderCounts.billingPending || undefined },
    { id: 'delivery_stage', label: 'Delivery & Dispatch', icon: Truck, badge: accountingOrderCounts.dispatch || undefined },
    { id: 'company_running_orders', label: 'Company Running Orders', icon: Boxes },
    { id: 'manage_customers', label: 'Manage Customers', icon: User },
    { id: 'mounting_pcb', label: 'Mounting PCB Records', icon: Layers, badge: pendingPcbReturnCount ? `${pendingPcbReturnCount} Pending Action${pendingPcbReturnCount === 1 ? '' : 's'}` : undefined }
  ];

  const renderPcbMountingJournalUsage = (journal: any) => {
    const bareNames = new Map<string, string>(pcbMountingItems.map(item => [String(item.id), String(item.name || item.id)] as [string, string]));
    const finishedNames = new Map<string, string>(pcbMountingItems.flatMap(item => (item.finishedItems || []).map((finish: any) => [String(finish.id), String(finish.name || finish.id)] as [string, string])));
    const smdNames = new Map<string, string>(pcbMountingSmdItems.map(item => [String(item.id), String(item.name || item.id)] as [string, string]));
    const grouped = new Map<string, { finishedItemId: string; bareItemId: string; finishedQuantity: number; bareQuantity: number; smd: Map<string, number> }>();
    const otherReturns: any[] = [];
    for (const line of Array.isArray(journal?.lines) ? journal.lines : []) {
      const type = String(line.type || '');
      const finishedItemId = String(line.finishedItemId || '');
      const bareItemId = String(line.bareItemId || '');
      if (type === 'BARE_RETURN' || type === 'SMD_RETURN') {
        otherReturns.push({ type, itemId: type === 'SMD_RETURN' ? String(line.smdItemId || '') : bareItemId, quantity: Number(line.quantity || 0) });
        continue;
      }
      if (!['FINISHED_RETURN', 'BARE_USED', 'SMD_CONSUMED'].includes(type)) continue;
      const key = finishedItemId + '\u0000' + bareItemId;
      let row = grouped.get(key);
      if (!row) {
        row = { finishedItemId, bareItemId, finishedQuantity: 0, bareQuantity: 0, smd: new Map<string, number>() };
        grouped.set(key, row);
      }
      const quantity = Number(line.quantity || 0);
      if (type === 'FINISHED_RETURN') row.finishedQuantity += quantity;
      else if (type === 'BARE_USED') row.bareQuantity += quantity;
      else {
        const smdItemId = String(line.smdItemId || '');
        row.smd.set(smdItemId, (row.smd.get(smdItemId) || 0) + quantity);
      }
    }
    return (
      <div data-theme-pcb-journal-usage data-scroll-container data-theme-surface-level="3" className="theme-token-surface mt-2.5 w-full space-y-2.5 overflow-x-auto overflow-y-visible overscroll-x-contain overscroll-y-auto rounded-xl border p-3 sm:p-3.5 text-sm">
        {grouped.size > 0 && <table data-theme-pcb-journal-table className="w-full min-w-[620px] text-left text-xs sm:text-sm">
          <thead><tr className="border-b text-[11px] font-bold uppercase"><th className="py-2 pr-3">Finish PCB returned</th><th className="py-2 pr-3">Bare PCB used</th><th className="py-2">SMD used</th></tr></thead>
          <tbody>{Array.from(grouped.values()).map((row, index) => <tr key={row.finishedItemId + row.bareItemId + index} className="border-b last:border-0 align-top">
            <td className="py-2 pr-3"><span className="block font-semibold">{finishedNames.get(row.finishedItemId) || row.finishedItemId || 'Finish PCB'}</span><span className="text-[var(--theme-muted)]">{row.finishedQuantity.toLocaleString('en-IN')} pcs returned</span></td>
            <td className="py-2 pr-3"><span className="block font-semibold">{bareNames.get(row.bareItemId) || row.bareItemId || 'Bare PCB'}</span><span className="text-slate-600">{row.bareQuantity.toLocaleString('en-IN')} pcs used</span></td>
            <td className="py-2">{Array.from(row.smd.entries()).length ? Array.from(row.smd.entries()).map(([id, quantity]) => <span key={id} className="block"><strong>{smdNames.get(id) || id || 'SMD'}</strong><span className="text-slate-600"> · {quantity.toLocaleString('en-IN')} pcs</span></span>) : <span className="text-[var(--theme-muted)]">—</span>}</td>
          </tr>)}</tbody>
        </table>}
        {otherReturns.length > 0 && <table data-theme-pcb-journal-table className="w-full min-w-[420px] text-left text-xs sm:text-sm">
          <thead><tr className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-700"><th className="py-2 pr-3">Other physical return</th><th className="py-2">Quantity</th></tr></thead>
          <tbody>{otherReturns.map((row, index) => <tr key={row.type + row.itemId + index} className="border-b last:border-0"><td className="py-2 pr-3">{row.type === 'SMD_RETURN' ? 'SMD returned · ' + (smdNames.get(row.itemId) || row.itemId) : 'Bare PCB returned · ' + (bareNames.get(row.itemId) || row.itemId)}</td><td className="py-2 font-semibold">{row.quantity.toLocaleString('en-IN')} pcs</td></tr>)}</tbody>
        </table>}
      </div>
    );
  };

  const inquiryPiItems = selectedInquiryForPi?.inquiryItems?.length
    ? selectedInquiryForPi.inquiryItems
    : selectedInquiryForPi ? [{
        productName: selectedInquiryForPi.productName || selectedInquiryForPi.productModel || 'Enquiry item',
        modelNumber: selectedInquiryForPi.modelNumber || '',
        variant: selectedInquiryForPi.selectedVariant || '',
        quantity: Number(selectedInquiryForPi.quantity) || 1,
        quotedPrice: (selectedInquiryForPi as EnquiryRecord & { quotedPrice?: string }).quotedPrice
      }] : [];

  // Action: Handle Submit Inquiry PI
  const handleSubmitInquiryPi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInquiryForPi) return;
    if (!inquiryPiFile) {
      alert('Please upload a Proforma Invoice PDF or document first.');
      return;
    }

    setInquiryPiSubmitting(true);
    try {
      const res = await fetch(`/api/crm/inquiries/${selectedInquiryForPi.id}/pi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileUrl: inquiryPiFile,
          fileName: inquiryPiFileName || 'Estimate_PI.pdf',
          notes: inquiryPiNotes,
          paymentBreakdown: inquiryPiPaymentBreakdown || undefined,
          accountantName: memberUser?.name || 'Mehul Mehta (Accounts Manager)'
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setInquiryPiSuccess('Inquiry Estimate PI successfully generated and attached!');
        setPendingInquiryPiRecords(current => current.filter(record => String(record.id) !== String(selectedInquiryForPi.id)));
        setInquiryPiPendingTotal(current => Math.max(0, current - 1));
        setTimeout(() => {
          setSelectedInquiryForPi(null);
          setInquiryPiFile('');
          setInquiryPiFileName('');
          setInquiryPiNotes('');
          setInquiryPiPaymentBreakdown(null);
          setPiInitialSnapshot(null);
          setInquiryPiSuccess('');
          loadData();
        }, 1200);
      } else {
        alert(data.error || 'Failed to update Inquiry PI');
      }
    } catch {
      alert('Network error submitting Inquiry PI');
    } finally {
      setInquiryPiSubmitting(false);
    }
  };

  // Action: Open Stock Journal (JV) Verification Modal
  const handleOpenJvModal = (order: OrderRecord) => {
    setSelectedOrderForJvPosting(order);
    setJvNumberInput('');
    setJvNotesInput('');
    setJvTerminationReason('');
    setJvErrorMessage('');
    setJvSuccessMessage('');

    setJvVerifiedItems(stockJvItems(order));
  };

  const handleToggleJvItem = (index: number) => {
    setJvVerifiedItems(prev => prev.map((item, i) => {
      if (i === index) {
        if (item.isRejected) return item; // Cannot check rejected items
        return { ...item, checked: !item.checked };
      }
      return item;
    }));
  };

  const handleToggleAllJvItems = (checked: boolean) => {
    setJvVerifiedItems(prev => prev.map(item => {
      if (item.isRejected) return { ...item, checked: false }; // Never check rejected items
      return { ...item, checked };
    }));
  };

  // Action: Submit Verified Stock Journal (JV Done)
  const handleExecuteStockJv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForJvPosting) return;

    const checkedItems = jvVerifiedItems.filter(i => i.checked && !i.isRejected);
    if (checkedItems.length === 0) {
      setJvErrorMessage('Please select and check at least one valid item row in the matrix before posting.');
      return;
    }

    setJvSubmitting(true);
    setJvErrorMessage('');
    setJvSuccessMessage('');

    const totalVerifiedQty = checkedItems.reduce((acc, it) => acc + (Number(it.actualIssuedQty) || 0), 0);
    const jvRef = jvNumberInput.trim() || `JV-${Date.now().toString().slice(-6)}`;

    try {
      const { response: res, payload: data } = await fetchAccountingOrderMutation(`/api/accounting/stock-jv/${selectedOrderForJvPosting.id}/post`, selectedOrderForJvPosting.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          jvNumber: jvRef,
          notes: jvNotesInput.trim(),
          items: jvVerifiedItems.map(({ id, checked }) => ({ id, checked })),
          totalQuantity: totalVerifiedQty,
          updatedBy: memberUser?.name || 'Mehul Mehta (Accounts Manager)'
        })
      });

      if (!res.ok || !data.success) {
        if (res.status === 409 && data.code === 'ORDER_VERSION_CONFLICT' && data.order) {
          const latestOrder = data.order as OrderRecord;
          setSelectedOrderForJvPosting(current => current ? { ...current, ...latestOrder } : current);
          setJvVerifiedItems(stockJvItems(latestOrder));
          setJvErrorMessage('This order changed while you were verifying it. The latest order and quantities are loaded; review the checked items and post again.');
        } else {
          setJvErrorMessage(data.message || data.error || 'Failed to post stock JV.');
        }
      } else {
        const savedJvRef = String(data.order?.lastJvNumber || jvRef);
        setJvSuccessMessage(data.alreadyPosted
          ? `Stock Journal JV #${savedJvRef} was already posted. The order has been moved to Stock Journal History.`
          : `Stock Journal JV #${savedJvRef} posted! Order verified and moved to Stock Journal History.`);
        // Reflect the durable SQL state immediately so the order leaves pending.
        setOrders(prev => prev.map(o => o.id === selectedOrderForJvPosting.id ? {
          ...o,
          stockJournalStatus: 'POSTED',
          lastJvNumber: savedJvRef
        } : o));

        setTimeout(() => {
          setSelectedOrderForJvPosting(null);
          setJvSuccessMessage('');
          loadData();
        }, 1200);
      }
    } catch {
      setJvErrorMessage('Network error posting Stock JV.');
    } finally {
      setJvSubmitting(false);
    }
  };

  const handleTerminateReadyStockJv = async () => {
    if (!selectedOrderForJvPosting) return;
    const reason = jvTerminationReason.trim();
    if (reason.length < 5) {
      setJvErrorMessage('Enter a reason of at least 5 characters.');
      return;
    }
    setJvSubmitting(true);
    setJvErrorMessage('');
    setJvSuccessMessage('');
    try {
      const res = await fetch(`/api/accounting/stock-jv/${selectedOrderForJvPosting.id}/not-required`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, updatedBy: memberUser?.name || 'Accounting' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setJvErrorMessage(data.error || 'Could not close this Stock Journal entry.');
        return;
      }
      setOrders(prev => prev.map(o => o.id === selectedOrderForJvPosting.id ? {
        ...o, stockJournalStatus: 'NOT_APPLICABLE', materialStatus: 'NOT_APPLICABLE',
        materialIssuedQty: 0, stockJournalQuantity: 0
      } : o));
      setJvSuccessMessage('Entry marked not required. The audit history has been retained.');
      setTimeout(() => {
        setSelectedOrderForJvPosting(null);
        setJvSuccessMessage('');
        loadData();
      }, 1000);
    } catch {
      setJvErrorMessage('Network error closing Stock Journal entry.');
    } finally {
      setJvSubmitting(false);
    }
  };

  // Fallback direct quick post
  const handlePostStockJv = async (orderId: string) => {
    const ord = orders.find(o => o.id === orderId);
    if (ord) {
      handleOpenJvModal(ord);
      return;
    }
  };

  const handlePostFinishedStockChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFinishedStockOrder) return;
    const ref = finishedJvNumberInput.trim();
    if (!ref) {
      setFinishedJvError('Enter the mandatory Stock JV number before posting.');
      return;
    }
    setFinishedJvSubmitting(true); setFinishedJvError('');
    try {
      const { response, payload: data } = await fetchAccountingOrderMutation('/api/accounting/stock-jv/' + selectedFinishedStockOrder.id + '/finished-stock-change/post', selectedFinishedStockOrder.id, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jvNumber: ref, updatedBy: memberUser?.name || 'Accounting Department' })
      });
      if (!response.ok || !data.success) { setFinishedJvError(data.error || 'Could not post finished stock change JV.'); return; }
      setOrders(prev => prev.map(order => order.id === selectedFinishedStockOrder.id ? { ...order, finishedStockChangeRequest: data.order.finishedStockChangeRequest } : order));
      setSelectedFinishedStockOrder(null); loadData();
    } catch { setFinishedJvError('Network error posting finished stock change JV.'); }
    finally { setFinishedJvSubmitting(false); }
  };
  // Action: Create Immutable Order PI Revision
  const handleCreatePiRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderForPi) return;
    setPiErrorMessage('');
    setPiSuccessMessage('');

    if (!piFileUrl.trim()) {
      setPiErrorMessage('PI File is mandatory. Payment terms and notes are optional.');
      return;
    }

    setPiSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${selectedOrderForPi.id}/pi`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          piFileUrl: piFileUrl.trim(),
          accountingMessage: accountingMessage.trim(),
          changeReason: piChangeReason.trim() || undefined,
          createdBy: memberUser?.name || 'Mehul Mehta (Accounts Manager)',
          paymentBreakdown: piPaymentBreakdown || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        setPiErrorMessage(data.error || 'Failed to submit PI revision.');
      } else {
        setPiSuccessMessage(`PI Revision #${data.revision.revisionNumber} generated and notified to Sales Rep!`);
        setTimeout(() => {
          setSelectedOrderForPi(null);
          setPiFileUrl('');
          setPiFileName('');
          setAccountingMessage('');
          setPiChangeReason('');
          setPiSuccessMessage('');
          loadData();
        }, 1500);
      }
    } catch {
      setPiErrorMessage('Network error submitting PI revision.');
    } finally {
      setPiSubmitting(false);
    }
  };

  // Action: Execute Formal Tax Billing
  const handleExecuteBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeBilling(false);
  };

  const executeBilling = async (forceToSave: boolean) => {
    if (!selectedOrderForBilling) return;
    setBillingErrorMessage('');
    setBillingSuccessMessage('');

    if (!invoiceNumber.trim()) {
      setBillingErrorMessage('Invoice Number is strictly mandatory.');
      return;
    }

    const numAmt = Number(invoiceAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      setBillingErrorMessage('Please enter a valid positive numeric Invoice Amount.');
      return;
    }

    const approvedBreakdown = getApprovedPiPaymentBreakdown(selectedOrderForBilling);
    if (!isSplitDelivery && approvedBreakdown && Number.isFinite(Number(approvedBreakdown.billingComparableTotal))) {
      const comparison = compareFinalInvoiceToPi(Number(approvedBreakdown.billingComparableTotal), numAmt);
      if (!comparison.matched && !forceToSave) {
        setForceBillingSave(false);
        setBillingMismatchPrompt({ expectedPiAmount: comparison.expected, finalInvoiceAmount: comparison.actual, difference: comparison.difference, splitDelivery: false });
        return;
      }
    }

    setBillingSubmitting(true);
    try {
      const { response: res, payload: data } = await fetchAccountingOrderMutation(`/api/orders/${selectedOrderForBilling.id}/billing`, selectedOrderForBilling.id, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNumber: invoiceNumber.trim(),
          invoiceAmount: numAmt,
          billingPaymentAmounts: getPiBillingPaymentExpectation(approvedBreakdown) ? billingPaymentInput : undefined,
          forceToSave,
          invoicePdfUrl: invoicePdfUrl.trim() || undefined,
          isSplitDelivery,
          deliveryPart: isSplitDelivery ? {
            partNumber: (selectedOrderForBilling.deliveryParts?.length || 0) + 1,
            dispatchedQuantity: Number(splitQuantity) || 1,
            invoiceNumber: invoiceNumber.trim(),
            invoiceAmount: numAmt,
            invoicePdfUrl: invoicePdfUrl.trim() || undefined,
            status: 'billed',
            createdAt: new Date().toISOString()
          } : undefined,
          updatedBy: memberUser?.name || 'Mehul Mehta (Accounts Manager)'
        })
      });

  
    if (!res.ok || !data.success) {
        if (res.status === 409 && data.requiresForceSave && data.billingReconciliation) {
          setForceBillingSave(false);
          setBillingMismatchPrompt(data.billingReconciliation);
        }
        setBillingErrorMessage(data.message || data.error || 'Failed to record invoice.');
      } else {
        setBillingSuccessMessage(data.billingReconciliationProgress?.pending
          ? `Split invoice #${invoiceNumber} saved. Cumulative billed quantity: ${data.billingReconciliationProgress.billedQuantity}/${data.billingReconciliationProgress.totalQuantity}. PI comparison will run after the final delivery.`
          : data.billingReconciliation && !data.billingReconciliation.matched
            ? `Invoice #${invoiceNumber} force-saved after confirmation. PI mismatch: expected ₹${Number(data.billingReconciliation.expectedPiAmount).toFixed(2)}, final billed ₹${Number(data.billingReconciliation.finalInvoiceAmount).toFixed(2)}.`
            : `Invoice #${invoiceNumber} recorded! Order cleared for dispatch release.`);
        // Optimistically update order in state
        setOrders(prev => prev.map(o => o.id === selectedOrderForBilling.id ? {
          ...o,
          billingStatus: data.billingStatus || 'BILLING_COMPLETED',
          invoiceNumber: data.invoiceNumber || invoiceNumber.trim(),
          invoiceAmount: Number(data.invoiceAmount ?? numAmt),
          invoicePdfUrl: invoicePdfUrl.trim() || undefined,
          deliveryParts: data.deliveryParts || o.deliveryParts,
          billingReconciliationProgress: data.billingReconciliationProgress || o.billingReconciliationProgress,
          billingReconciliation: data.billingReconciliation || o.billingReconciliation
        } : o));

        setTimeout(() => {
          setSelectedOrderForBilling(null);
          setInvoiceNumber('');
          setInvoiceAmount('');
          setBillingPaymentInput({ cashAmount: '', bankAmount: '' });
          setInvoicePdfUrl('');
          setInvoiceFileName('');
          setIsSplitDelivery(false);
          setSplitQuantity('');
          setBillingMismatchPrompt(null);
          setForceBillingSave(false);
          setBillingSuccessMessage('');
          setActiveNavTab('billing_history');
          loadData();
        }, 1200);
      }
    } catch {
      setBillingErrorMessage('Network error submitting billing details.');
    } finally {
      setBillingSubmitting(false);
    }
  };

  // Action: Open and Prepare Edit Billing Modal
  const handleOpenEditBillingModal = (order: OrderRecord) => {
    setEditingBillingOrder(order);
    setEditInvoiceNumber(order.invoiceNumber || '');
    setEditBillingPaymentInput({ cashAmount: order.billingPaymentAmounts?.cashAmount?.toString() ?? '', bankAmount: order.billingPaymentAmounts?.bankAmount?.toString() ?? '' });
    setEditInvoiceAmount(String(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount || order.totalAmount || ''));
    setEditInvoicePdfUrl(order.invoicePdfUrl || '');
    setEditInvoiceFileName(order.invoicePdfUrl ? (order.invoicePdfUrl.split('/').pop() || 'Tax_Invoice.pdf') : '');
    setEditInvoiceDate(order.invoiceDate || order.date || new Date().toISOString().split('T')[0]);
    setEditBillingNotes(order.billingNotes || '');
    setEditBillingErrorMessage('');
    setEditBillingSuccessMessage('');
    setEditBillingMismatchPrompt(null);
    setForceEditBillingSave(false);
  };

  // Save edited billing details only after the approved PI amount has been reconciled.
  const handleSaveEditBilling = async (e: React.FormEvent) => {
    e.preventDefault();
    await executeEditBillingSave(false);
  };

  const executeEditBillingSave = async (forceToSave: boolean) => {
    if (!editingBillingOrder) return;
    setEditBillingErrorMessage('');
    setEditBillingSuccessMessage('');

    if (!editInvoiceNumber.trim()) {
      setEditBillingErrorMessage('Invoice Number is required.');
      return;
    }

    const numAmt = Number(editInvoiceAmount);
    if (isNaN(numAmt) || numAmt <= 0) {
      setEditBillingErrorMessage('Please enter a valid positive numeric Invoice Amount.');
      return;
    }

    const approvedBreakdown = getApprovedPiPaymentBreakdown(editingBillingOrder);
    if (approvedBreakdown && Number.isFinite(Number(approvedBreakdown.billingComparableTotal))) {
      const comparison = compareFinalInvoiceToPi(Number(approvedBreakdown.billingComparableTotal), numAmt);
      if (!comparison.matched && !forceToSave) {
        setForceEditBillingSave(false);
        setEditBillingMismatchPrompt({
          expectedPiAmount: comparison.expected,
          finalInvoiceAmount: comparison.actual,
          difference: comparison.difference
        });
        setEditBillingErrorMessage('PI Amount and Billing Amount do not match.');
        return;
      }
    }

    setEditBillingSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${editingBillingOrder.id}/billing`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNumber: editInvoiceNumber.trim(),
          invoiceAmount: numAmt,
          billingPaymentAmounts: getPiBillingPaymentExpectation(approvedBreakdown) || editingBillingOrder.billingPaymentAmounts ? editBillingPaymentInput : undefined,
          forceToSave,
          invoicePdfUrl: editInvoicePdfUrl.trim() || undefined,
          invoiceDate: editInvoiceDate || undefined,
          billingNotes: editBillingNotes.trim() || undefined,
          updatedBy: memberUser?.name || 'Mehul Mehta (Accounts Manager)'
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 409 && data.requiresForceSave && data.billingReconciliation) {
          setForceEditBillingSave(false);
          setEditBillingMismatchPrompt(data.billingReconciliation);
          setEditBillingErrorMessage(data.message || data.error || 'PI Amount and Billing Amount do not match.');
        } else {
          setEditBillingErrorMessage(data.message || data.error || 'Failed to update billing details.');
        }
        return;
      }

      setEditBillingMismatchPrompt(null);
      setForceEditBillingSave(false);
      setEditBillingSuccessMessage(data.billingReconciliation && !data.billingReconciliation.matched
        ? `Tax Invoice #${editInvoiceNumber} force-saved after confirmation. PI mismatch: expected ₹${Number(data.billingReconciliation.expectedPiAmount).toFixed(2)}, bill ₹${Number(data.billingReconciliation.finalInvoiceAmount).toFixed(2)}.`
        : `Tax Invoice #${editInvoiceNumber} updated successfully!`);
      setOrders(prev => prev.map(o => (o.id === editingBillingOrder.id || o.masterOrderId === editingBillingOrder.id) ? {
        ...o,
        invoiceNumber: editInvoiceNumber.trim(),
        invoiceAmount: numAmt,
        finalInvoiceAmount: numAmt,
        billedAmount: numAmt,
        totalAmount: numAmt,
        invoicePdfUrl: editInvoicePdfUrl.trim() || undefined,
        invoiceDate: editInvoiceDate || undefined,
        billingNotes: editBillingNotes.trim() || undefined,
        billingStatus: data.billingStatus || 'BILLING_COMPLETED',
        billingReviewRequired: false,
        billingReconciliation: data.billingReconciliation || o.billingReconciliation
      } : o));

      setTimeout(() => {
        setEditingBillingOrder(null);
        setEditBillingSuccessMessage('');
        loadData();
      }, 1200);
    } catch {
      setEditBillingErrorMessage('Network error updating billing details.');
    } finally {
      setEditBillingSubmitting(false);
    }
  };

  // Filter datasets by search query
  const matchesSearch = (str?: string) => {
    if (!searchQuery.trim()) return true;
    return (str || '').toLowerCase().includes(searchQuery.toLowerCase());
  };

  const filteredBillingHistoryOrders = completedBillingOrders.filter(order =>
    [order.id, order.masterOrderId, order.customerShopName, order.customerName, order.invoiceNumber, order.city]
      .some(value => matchesSearch(String(value || '')))
  );
  const filteredBillingHistoryTotal = filteredBillingHistoryOrders.reduce((sum, order) =>
    sum + (Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount || order.totalAmount) || 0), 0
  );
  const hasBillingHistorySearch = Boolean(searchQuery.trim());

  return (
    <OperationalDashboardLayout
      enableRenderErrorFallback
      departmentTitle="Accounting & Billing Hub"
      departmentCode="HOC-ACC-101"
      userName={memberUser?.name || 'Accounting'}
      userEmployeeId={memberUser?.memberId || ''}
      userMobile={memberUser?.mobile || ''}
      navItems={navItems}
      activeNavTab={accountingStageForTab(activeNavTab)}
      onSelectNavTab={(tab) => tab === 'order_search' || tab === 'manage_customers' || tab === 'mounting_pcb' ? setActiveNavTab(tab) : selectAccountingStage(tab)}
      onSyncData={handleSyncData}
      onLogout={logout}
      syncing={syncing}
      embeddedInAdmin={embeddedInAdmin}
      onScanClick={() => setIsScannerOpen(true)}
      profileCardClickable={true}
    >
      {incomingBanner && (
        <div className="mb-4 bg-emerald-600 text-white font-bold px-4 py-3 rounded-xl shadow-lg flex items-center justify-between animate-bounce">
          <span>{incomingBanner}</span>
          <button onClick={() => setIncomingBanner(null)} className="text-white bg-emerald-700 px-2 py-1 rounded-lg text-sm">Dismiss</button>
        </div>
      )}
      {ordersFeedError && (
        <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900">
          <div>
            <p className="font-bold">{ordersFeedError}</p>
            <p className="mt-1 text-xs">{ordersLastSuccessfulRefresh ? `Last successful refresh: ${new Date(ordersLastSuccessfulRefresh).toLocaleString('en-IN')}` : 'No successful refresh is available yet.'}</p>
          </div>
          <button type="button" onClick={() => {
            void loadData(true);
          }} className="rounded-lg border border-red-400 bg-white px-3 py-2 text-xs font-bold text-red-800">Retry</button>
        </div>
      )}
      {activeNavTab === 'order_search' ? (
        <UniversalOrderSearchPage
          setCurrentView={setCurrentView}
          onBack={() => setActiveNavTab('inquiry_pi')}
          staffRole="ACCOUNTING"
          staffName={memberUser?.name || 'Accounting'}
        />
      ) : activeNavTab === 'company_running_orders' ? (
        <CompanyRunningOrdersTab />
      ) : activeNavTab === 'manage_customers' ? (
        <AccountingCustomerManagementPage />
      ) : activeNavTab === 'mounting_pcb' ? (
        <MountingPcbTab />
      ) : activeNavTab === 'bank_details' ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">Bank Details &amp; QR Settings</h2>
            <p className="mt-1 text-xs text-slate-600">These saved details are included in generated PI documents only when payment is 100% by bank.</p>
          </div>
          <AccountingBankDetailsSettings />
        </div>
      ) : activeNavTab === 'profile_settings' ? (
        <div className="space-y-4">
          <button type="button" onClick={() => setActiveNavTab('inquiry_pi')} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700">
            Back to Accounting Dashboard
          </button>
          <StaffProfileSettingsSection roleName="Accounting" />
        </div>
      ) : (
      <div className="space-y-3 sm:space-y-6">
        {/* Main Action Card with Horizontal Pipeline Tabs */}
        <div data-accounting-pipeline="true" data-theme-surface-level="2" className="bg-white rounded-2xl sm:rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          {/* Pipeline Stage Bar */}
          <div data-accounting-stage-row="true" className="p-2 sm:p-5 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 px-0.5 pb-2 sm:pb-2.5">
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
                <h3 className="text-sm font-bold tracking-tight text-slate-900 sm:text-lg">Accounting &amp; Commercial Billing Pipelines</h3>
                <span className="text-[11px] font-semibold text-slate-500 sm:text-xs">
                  Total: <strong className="font-mono text-slate-900">{orders.length}</strong> Orders
                </span>
              </div>
              <div className="ml-auto flex max-w-full min-w-0 items-center gap-2">
              <MonthSelect value={orderMonth} options={orderMonthOptions} label="Select billing and delivery history month" busy={loading} onChange={month => {
                orderMonthRef.current = month;
                setOrderMonth(month);
                setLoadedFeeds(current => ({ ...current, inquiryPending: false, inquiries: false, material: false, finished: false, pcb: false }));
                setInquiryPiHasMore(false);
                setStockJvHasMore(false);
                setFinishedStockJvHasMore(false);
                setMountPcbHistoryHasMore(false);
                setOlderOrdersCursor(null);
                setHasOlderOrders(false);
                setAccountingOrderCounts(counts => ({ ...counts, billingHistory: 0, billingTotalAmount: 0, dispatch: counts.dispatchWithoutBill, dispatchWithBill: 0 }));
                void loadData();
              }} />
              <button
                type="button"
                onClick={handleSyncData}
                disabled={syncing}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
                title={syncing ? 'Syncing Live Data' : 'Sync Live Data'}
                aria-label={syncing ? 'Syncing Live Data' : 'Sync Live Data'}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              </button>
              </div>
            </div>

            <div data-accounting-stage-cards="true" className="px-2 sm:px-3 pt-1">
              <PipelineDistributionCards
                accountingStageStyle
                title="Accounting Pipeline Stages"
                cards={distributionCards}
                activeCardId={accountingStageForTab(activeNavTab)}
                compactDesktop
                desktopBadgeLayout
                mobileFixed
                onSelectCard={(id) => selectAccountingStage(id)}
              />
            </div>

            {(() => {
              const tabsByStage: Record<string, Array<{ id: string; label: string; compactLabel?: string; count?: number }>> = {
                proforma_invoice: [
                  { id: 'inquiry_pi', label: 'Inquiry PI Pending', compactLabel: 'INQ PI', count: loadedFeeds.inquiryPending ? inquiryPiPendingTotal : undefined },
                  { id: 'order_pi', label: 'Order PI Pending', compactLabel: 'ORD PI', count: loadedFeeds.orders ? accountingOrderCounts.orderPiPending : undefined },
                  { id: 'inquiry_pi_revisions', label: 'Inquiry PI Revision', compactLabel: 'INQ REV', count: loadedFeeds.inquiries ? inquiryPiDoneTotal : undefined },
                  { id: 'pi_revisions', label: 'Order PI Revision', compactLabel: 'ORD REV', count: isOrderMonthLoaded ? accountingOrderCounts.piRevisions : undefined }
                ],
                stock_journal: [
                  { id: 'stock_jv', label: 'Material Issue JV', compactLabel: 'ISSUE', count: loadedFeeds.orders ? accountingOrderCounts.stockJvPending : undefined },
                  { id: 'finished_stock_change', label: 'Stock Change JV', compactLabel: 'STK', count: loadedFeeds.orders ? accountingOrderCounts.finishedStockChangePending : undefined },
                  { id: 'pcb_mount_pending', label: 'PCB Mount JV', compactLabel: 'PCB JV', count: loadedFeeds.pcb ? pendingPcbMountingJournals.length : undefined },
                  { id: 'jv_history', label: 'Material Issue History', compactLabel: 'ISS H', count: loadedFeeds.material ? stockJvTotal : undefined },
                  { id: 'finished_stock_history', label: 'Stock Change History', compactLabel: 'STK H', count: loadedFeeds.finished ? finishedStockJvTotal : undefined },
                  { id: 'pcb_mount_history', label: 'PCB Mount History', compactLabel: 'PCB H', count: loadedFeeds.pcb ? mountPcbHistoryTotal : undefined }
                ],
                billing_stage: [
                  { id: 'billing', label: 'Billing Pending', compactLabel: 'Pending', count: loadedFeeds.orders ? accountingOrderCounts.billingPending : undefined },
                  { id: 'billing_history', label: 'Billing History', compactLabel: 'History', count: isOrderMonthLoaded ? accountingOrderCounts.billingHistory : undefined }
                ],
                delivery_stage: [
                  { id: 'delivery_without_bill', label: 'Delivery Without Bill', compactLabel: 'No Bill', count: loadedFeeds.orders ? deliveryWithoutBillTotal : undefined },
                  { id: 'delivery_with_bill', label: 'Delivery With Bill', compactLabel: 'Billed', count: isOrderMonthLoaded ? deliveryWithBillTotal : undefined }
                ]
              };
              const currentStage = accountingStageForTab(activeNavTab);
              const subtabs = tabsByStage[currentStage];
              return subtabs ? (
                <div data-theme-accounting-subtabs ref={accountingSubtabsScrollRef} onScroll={rememberAccountingSubtabsScroll} className="overflow-hidden border-b border-slate-100 px-1 py-2 sm:px-5 sm:overflow-x-auto" role="tablist" aria-label={currentStage + ' subtabs'}>
                  <div className="grid w-full gap-1 sm:flex sm:w-full sm:min-w-0 sm:gap-2 lg:gap-3" style={{ gridTemplateColumns: `repeat(${subtabs.length}, minmax(0, 1fr))` }}>
                    {subtabs.map(tab => (
                      <button key={tab.id} type="button" role="tab" aria-selected={activeNavTab === tab.id} data-theme-accounting-tab data-theme-stage-tab="true" onClick={() => preserveAccountingSubtabScroll(() => setActiveNavTab(tab.id))}
                        className="inline-flex min-w-0 min-h-12 flex-col items-center justify-center gap-1 rounded-xl border px-1.5 py-2 text-[11px] font-bold transition-colors sm:flex-1 sm:flex-row sm:gap-2 sm:px-3 sm:py-3 sm:text-sm lg:text-base cursor-pointer">
                        <span className="min-w-0 truncate" title={tab.label}>{tab.compactLabel ? <><span className="hidden sm:inline">{tab.label}</span><span className="sm:hidden">{tab.compactLabel}</span></> : tab.label}</span><span data-theme-accounting-count className="pipeline-stage-tab-count shrink-0 rounded-full px-2 py-0.5 text-xs font-black tabular-nums sm:px-3 sm:py-1 sm:text-sm lg:text-base">{tab.count ?? '—'}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null;
            })()}

            {/* Search and sort stay together in a single row on both mobile and desktop. */}
            <div data-operational-order-filter-row className="crm-scroll-row flex flex-row items-center gap-2 overflow-x-auto flex-nowrap py-0.5">
              <div className="relative flex-1 min-w-[175px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search order #, customer shop, invoice, city, or product SKU..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:bg-white focus:border-amber-400 focus:outline-hidden transition-all text-slate-800"
                />
                {searchQuery && (
                  <button
                    type="button"
                    data-search-clear="true"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
                    aria-label="Clear order search"
                  >
                    ×
                  </button>
                )}
              </div>

              <div data-accounting-sort-control className="flex shrink-0 w-[165px] sm:w-[230px] items-center gap-1 rounded-xl border px-2 py-1.5 shadow-3xs">
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] font-black whitespace-nowrap hidden sm:inline">Sort:</span>
                <select
                  value={orderSortOption}
                  onChange={(e) => setOrderSortOption(e.target.value as UniversalOrderSortOption)}
                  className="w-full min-w-0 bg-transparent text-xs font-bold outline-none cursor-pointer"
                  title="Universal order sorting — Newest First by default"
                >
                  {UNIVERSAL_SORT_OPTIONS.map(opt => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            </div>

          {/* Tab 1: Inquiry PI Pending */}
          {activeNavTab === 'inquiry_pi' && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Lead Inquiries Awaiting Estimate PI</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">{pendingInquiryPis.length} loaded of {inquiryPiPendingTotal || pendingInquiryPis.length} total</p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto px-3 py-1 bg-amber-50 text-amber-800 border border-amber-200 rounded-full text-xs font-bold leading-tight">
                  {inquiryPiPendingTotal} Inquiries Pending
                </span>
              </div>

              {pendingInquiryPis.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  All customer inquiries currently have approved estimate PIs.
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingInquiryPis
                    .filter(i => matchesSearch(i.id) || matchesSearch(i.customerName) || matchesSearch(i.customerShopName) || matchesSearch(i.companyName) || matchesSearch(i.city))
                    .map((inq) => {
                      const isRejected = inq.inquiryPiStatus === 'REJECTED';
                      return (
                        <div key={inq.id} id={`enquiry-card-${inq.id}`} data-enquiry-id={inq.id} data-theme-order-card="true" data-vista-accounting-inquiry-card="true" className="accounting-card-neutral rounded-xl border border-slate-200 px-3 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900">{inq.customerShopName || inq.customerName || inq.companyName}</span>
                              <span className="text-[11px] text-slate-500 font-mono">📍 {inq.city || 'Surat'}</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                {inq.source === 'whatsapp' ? 'WhatsApp Lead' : 'Trade Enquiry'}
                              </span>
                              {isRejected && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                                  <span>Revision Requested by Sales Rep</span>
                                </span>
                              )}
                            </div>
                            {isRejected && inq.inquiryPiRejectionReason && (
                              <p className="text-xs text-rose-700 font-medium bg-rose-50 px-2 py-1 rounded border border-rose-200">
                                <strong>Rejection Reason:</strong> "{inq.inquiryPiRejectionReason}"
                              </p>
                            )}
                            <p className="text-xs text-slate-600 line-clamp-1">{inq.message || inq.inquiryPiNotes || 'Product enquiry pending quote'}</p>
                            <span className="text-[10px] text-slate-400">Assigned Rep: {inq.salesRepName || 'Head of Sales'}</span>
                          </div>

                          <button
                            onClick={() => {
                              setSelectedInquiryForPi(inq);
                              setInquiryPiFile('');
                              setInquiryPiFileName('');
                              setInquiryPiNotes(inq.inquiryPiInstructions || inq.inquiryPiNotes || '');
                            }}
                            className={`px-3.5 py-2 text-xs font-bold rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5 transition-colors ${
                              isRejected
                                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{isRejected ? 'Upload Revised Estimate PI' : 'Upload & Issue Estimate PI'}</span>
                          </button>
                        </div>
                      );
                    })}
                  {pendingInquiryPiLoadError && <p role="alert" className="text-center text-xs font-semibold text-rose-700">{pendingInquiryPiLoadError}</p>}
                  <InlineLoadMoreButton
                    hasMore={pendingInquiryPiHasMore}
                    loading={loadingMorePendingInquiryPis}
                    onClick={() => { void loadMorePendingInquiryPis(); }}
                    label="Load more pending inquiries"
                    loadingLabel="Loading inquiries…"
                  />
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Order PI Pending */}
          {activeNavTab === 'order_pi' && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Official Master Orders Awaiting Initial / Revised PI</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">{orderPiPendingOrders.length} loaded of {accountingOrderCounts.orderPiPending || orderPiPendingOrders.length} total</p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto px-3 py-1 bg-orange-50 text-orange-800 border border-orange-200 rounded-full text-xs font-bold leading-tight">
                  {accountingOrderCounts.orderPiPending} Orders Pending
                </span>
              </div>

              {!ordersFeedError && accountingOrderCounts.orderPiPending === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  All active orders currently have valid approved Proforma Invoices.
                </div>
              ) : (
                <div className="space-y-3">
                  {orderPiPendingOrders
                    .filter(o => matchesSearch(o.masterOrderId) || matchesSearch(o.customerShopName) || matchesSearch(o.customerName))
                    .map((order, orderIndex) => {
                      const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                      const rejectedItems = (order.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
                      const totalQty = activeItems.length > 0 
                        ? activeItems.reduce((a, b) => a + (Number(b.quantity) || 0), 0) 
                        : (order.totalOrderedQty || 0);

                      return (
                        <div key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className={`${getAlternatingOrderCardClass(orderIndex)} accounting-card-neutral py-4 px-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl`}>
                          <div className="space-y-2 flex-1">
                            {/* Primary Card Title: Shop Logo + Big Shop Name */}
                            <div className="pb-1.5 border-b border-slate-100">
                              <ShopCardTitle
                                shopName={order.customerShopName || order.shopName}
                                shopLogoUrl={order.shopLogoUrl || (order as any).customerPhotoUrl}
                                city={order.customerCity || order.city}
                              />
                            </div>

                            {/* Second Line: Order ID & Status Badges */}
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`text-xs font-bold font-mono text-amber-800 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                                #{order.masterOrderId || order.id}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                {getPiRevisionCount(order) > 0 ? `Rev #${getPiRevisionCount(order)}` : 'New PI Required'}
                              </span>
                            </div>
                            {((order.piStatus as string) === 'PI_REVISION_REQUIRED' || (order.piStatus as string) === 'PI_REJECTED') && (order as any).piRejectionReason && (
                              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-800">
                                <strong>Sales representative requested:</strong> {(order as any).piRejectionReason}
                              </div>
                            )}
                            {(order as any).accountingReviewNotice && (
                              <div role="status" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-950">
                                <strong>Order revision requires review:</strong> {(order as any).accountingReviewNotice}
                              </div>
                            )}

                            <div className="flex items-center gap-4 text-xs font-medium text-slate-500 flex-wrap">
                              <span>Deliverable Qty: <strong className="text-slate-900 font-mono font-bold">{totalQty} pcs</strong></span>
                              {rejectedItems.length > 0 && (
                                <span className="text-rose-600 font-medium">({rejectedItems.length} rejected excluded)</span>
                              )}
                              <span>Order Type: <strong className="text-slate-900 font-mono">{order.orderType || 'SKD'}</strong></span>
                              <span>Sales Rep: <strong className="text-slate-900">{order.salesRepName || 'Paresh V'}</strong></span>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {getPiRevisionCount(order) > 0 && (
                              <button
                                onClick={() => void openOrderRevisionHistory(order)}
                                disabled={revisionHistoryLoadingOrderId === order.id}
                                data-accounting-card-action="secondary"
                                className="px-3 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl cursor-pointer flex items-center gap-1"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>{revisionHistoryLoadingOrderId === order.id ? 'Loading revisions…' : `Revisions (${getPiRevisionCount(order)})`}</span>
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setSelectedOrderForPi(order);
                                setPiPaymentBreakdown(null);
                                setPiFileUrl('');
                                setPiFileName('');
                                setAccountingMessage(order.piInstructions || '');
                                setPiChangeReason('');
                                setPiErrorMessage('');
                                setPiSuccessMessage('');
                              }}
                              className="px-4 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>{getPiRevisionCount(order) > 0 ? 'Create PI Revision' : 'Generate Master Order PI'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Tab 3: Stock Journal Pending */}
          {['stock_jv', 'finished_stock_change', 'pcb_mount_pending'].includes(activeNavTab) && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Inventory Stock Journal (JV) Consumption Queue</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">
                    {activeNavTab === 'stock_jv'
                      ? `${stockJvPendingOrders.length} loaded of ${accountingOrderCounts.stockJvPending || stockJvPendingOrders.length} total`
                      : activeNavTab === 'finished_stock_change'
                      ? `${finishedStockChangePendingOrders.length} loaded of ${accountingOrderCounts.finishedStockChangePending || finishedStockChangePendingOrders.length} total`
                      : `${pendingPcbMountingJournals.length} loaded`}
                  </p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto px-3 py-1 bg-cyan-50 text-cyan-800 border border-cyan-200 rounded-full text-xs font-bold leading-tight">
                  {activeNavTab === 'stock_jv' ? accountingOrderCounts.stockJvPending : activeNavTab === 'finished_stock_change' ? accountingOrderCounts.finishedStockChangePending : pendingPcbMountingJournals.length} Pending
                </span>
              </div>

              {activeNavTab === 'stock_jv' && stockJvPendingOrders.length < accountingOrderCounts.stockJvPending && (
                <p className="rounded-lg border border-cyan-200 bg-cyan-50 px-3 py-2 text-xs font-semibold text-cyan-900" role="status">
                  Loading older pending orders so the full stock journal queue is visible ({stockJvPendingOrders.length} of {accountingOrderCounts.stockJvPending})…
                </p>
              )}
              {activeNavTab === 'pcb_mount_pending' && pendingPcbMountingJournals.length > 0 && (
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 px-0.5"><div><h3 className="font-bold text-sm sm:text-base text-slate-900">PCB Mounting Usage Journals</h3><p className="text-xs text-slate-600">Job-work return usage journals and deleted-voucher stock corrections.</p></div><span className="rounded-full border pcb-journal-theme-badge px-2.5 py-1 text-xs font-bold">{pendingPcbMountingJournals.length} Pending action(s)</span></div>
                  {pcbMountingJournalMessage && <p role="status" data-theme-surface-level="3"
 className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-900">{pcbMountingJournalMessage}</p>}
                  {pendingPcbMountingJournals.map(journal => (
                    <article id={`order-card-pcb-${journal.id}`} data-order-id={journal.sourceVoucherNo || journal.id} data-theme-order-card="true" key={journal.id} className={journal.status === 'REVERSAL_PENDING' ? 'rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 sm:p-5 space-y-2.5 accounting-card-neutral' : 'rounded-2xl border pcb-journal-theme-outline bg-white p-4 sm:p-5 space-y-2.5 accounting-card-neutral'}>
                      <div className="flex flex-wrap items-center justify-between gap-2"><div><strong className="font-mono text-base sm:text-lg pcb-journal-theme-text">{journal.sourceVoucherNo}</strong><p className="text-xs sm:text-sm text-slate-600">{journal.partyName} · {journal.date}</p></div>{journal.status === 'REVERSAL_PENDING' ? <button type="button" disabled={postingPcbMountingJournalId === journal.id} onClick={() => void acknowledgePcbMountingReversal(journal)} className="rounded-xl bg-rose-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white disabled:opacity-50">{postingPcbMountingJournalId === journal.id ? 'Saving…' : 'Confirm stock correction'}</button> : <button type="button" disabled={postingPcbMountingJournalId === journal.id} onClick={() => void postPcbMountingJournal(journal)} className="rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold disabled:opacity-50" data-theme-button="primary">{postingPcbMountingJournalId === journal.id ? 'Posting…' : 'Post Journal'}</button>}</div>
                      {journal.status === 'REVERSAL_PENDING' && <p role="alert" className="mt-2 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-bold text-rose-900">{journal.reversalNotice || 'Source voucher deleted. Verify the posted stock entry and confirm its removal or reversal.'}</p>}
                      {renderPcbMountingJournalUsage(journal)}
                    </article>
                  ))}
                </div>
              )}
              {!ordersFeedError && activeNavTab === 'stock_jv' && accountingOrderCounts.stockJvPending === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  All material issuances have been posted to the permanent Stock Journal History.
                </div>
              ) : (
                <div className="space-y-3 sm:space-y-4">
                  {activeNavTab === 'stock_jv' && stockJvPendingOrders
                    .filter(o => [o.id, o.masterOrderId, getDisplayOrderReference(o as any), o.customerShopName, o.shopName, o.customerName, (o as any).partyName, (o as any).companyName, o.customerCity, o.city].some(value => matchesSearch(String(value || ''))))
                    .map((order) => {
                      const rejectedItems = (order.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
                      const issuedQty = stockJvItems(order).reduce((sum, item) => sum + (item.isRejected ? 0 : item.actualIssuedQty), 0);

                      return (
                        <article key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} aria-label={`Stock journal pending order ${order.masterOrderId || order.id}`} className="w-full min-w-0 rounded-2xl border-2 border-cyan-300 accounting-card-neutral p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`text-xs font-bold font-mono text-cyan-800 bg-cyan-50 border border-cyan-200/80 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                                #{getDisplayOrderReference(order as any) || order.masterOrderId || order.id}
                              </span>
                              <span className="text-xs font-bold text-slate-900">{order.customerShopName || order.shopName || order.customerName || (order as any).partyName || (order as any).companyName || 'Party reference unavailable'}</span>
                              <span className="text-[11px] text-slate-500">📍 {order.customerCity || order.city || (order as any).partyCity || ''}</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800">
                                Issued Material to Account: {issuedQty} units
                              </span>
                              {rejectedItems.length > 0 && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                  {rejectedItems.length} Rejected Excluded
                                </span>
                              )}
                            </div>
                            {(order as any).mixedPartOrderIds && (order as any).mixedBillingReady !== true && (
                              <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">
                                Mixed Line billing is waiting for Part {(order as any).mixedPartBilling?.A ? 'B' : (order as any).mixedPartBilling?.B ? 'A' : 'A and B'}. The full order matrix and final invoice will unlock when both parts arrive.
                              </div>
                            )}

                            <div className="text-xs text-cyan-800 bg-cyan-50/60 p-2 rounded-xl border border-cyan-200/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span>Store Keeper: <strong>{getRecordedStorekeeperName(order as any)}</strong></span>
                              <span>Target Quantity for Stock Ledger: <strong className="font-mono font-black">{issuedQty} units</strong></span>
                            </div>
                            {(order as any).stockJournalReviewRequired && (
                              <div role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-950">
                                <strong>Order changed — review this voucher before posting again.</strong>
                                <span className="mt-1 block">Voucher #{(order as any).stockJournalReviewVoucherNumber || order.lastJvNumber || 'N/A'} · Date: {(order as any).stockJournalReviewVoucherDate || 'Not recorded'} · Changed by: {(order as any).stockJournalReviewRequiredBy || 'Unknown'}.</span>
                                <span className="mt-1 block">Review the voucher against the updated order. {(order as any).stockJournalReviewReason || ''}</span>
                              </div>
                            )}
                            {order.productionRequisitionNotes && (
                              <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                                <strong className="inline text-[10px] uppercase tracking-wide">{order.productionRequisitionNoteBy || getInstructionAuthor(order, order.productionRequisitionNotes, 'PRODUCTION_STOCK_CHECK') || 'Legacy record'} (Stock): </strong>
                                <span className="whitespace-pre-wrap break-words">{order.productionRequisitionNotes}</span>
                              </div>
                            )}
                          </div>

                          <button
                            onClick={() => handleOpenJvModal(order)}
                            disabled={jvSubmitting && jvPostingId === order.id}
                            className="px-4 py-2.5 text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                          >
                            <Boxes className="w-3.5 h-3.5" />
                            <span>Post Stock Journal (JV)</span>
                          </button>
                        </article>
                      );
                    })}
                </div>
              )}

              {activeNavTab === 'finished_stock_change' && finishedStockChangePendingOrders.filter(order => {
                const parts = Array.isArray((order as any).quantityRevisionParts) ? (order as any).quantityRevisionParts : [];
                const searchValues = [order.id, order.masterOrderId, getDisplayOrderReference(order as any), order.customerShopName, order.shopName, order.customerName, (order as any).partyName, (order as any).companyName, order.customerCity, order.city, ...parts.flatMap((part: any) => [part.id, part.masterOrderId, getDisplayOrderReference(part), part.customerShopName, part.shopName, part.customerName, part.partyName])];
                return searchValues.some(value => matchesSearch(String(value || '')));
              }).map(order => {
                const parts = (order as any).quantityRevisionParts || [];
                const revisions = [...(order.quantityRevision ? [order] : []), ...parts];
                return revisions.map((part: any) => {
                  const revisionOrder = {
                    ...order, ...part,
                    customerShopName: part.customerShopName || order.customerShopName,
                    shopName: part.shopName || order.shopName,
                    customerName: part.customerName || order.customerName,
                    customerCity: part.customerCity || order.customerCity,
                    city: part.city || order.city,
                    partyName: part.partyName || (order as any).partyName,
                    companyName: part.companyName || (order as any).companyName,
                    masterOrderId: part.masterOrderId || order.masterOrderId || order.id,
                    mixedParentOrderId: part.mixedParentOrderId || order.mixedParentOrderId,
                    mixedPartCode: part.mixedPartCode || order.mixedPartCode,
                    isMixedChild: part.isMixedChild ?? (order as any).isMixedChild
                  };
                  return <OrderQuantityRevisionPanel key={part.id} order={revisionOrder}
                    audience="accounting" onChanged={() => { void loadData(true); }} />;
                });
              })}
              {activeNavTab === 'finished_stock_change' && finishedStockChangePendingOrders.some(order => order.finishedStockChangeRequest?.status === 'PENDING') && (
                <section className="space-y-3 border-t-2 border-amber-300 pt-4" aria-label="Finished stock change journal queue">
                  <h3 className="text-sm font-black text-amber-950">Finished Stock Change JVs ({finishedStockChangePendingOrders.length} Pending)</h3>
                  {finishedStockChangePendingOrders.filter(order => order.finishedStockChangeRequest?.status === 'PENDING' && (matchesSearch(order.masterOrderId) || matchesSearch(order.customerShopName) || matchesSearch(order.customerName))).map(order => {
                    const request = order.finishedStockChangeRequest!;
                    const changedQty = Number(request.changeQuantity ?? request.items?.reduce((sum, item) => sum + (Number(item.changeQuantity ?? item.quantity) || 0), 0) ?? request.readyStockQty) || 0;
                    return (
                      <article key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className="w-full min-w-0 rounded-2xl border-2 border-amber-300 accounting-card-neutral p-3 sm:p-4 text-slate-900 flex flex-col lg:flex-row lg:items-center justify-between gap-3 lg:gap-4">
                        <div className="space-y-2 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-xs font-bold font-mono text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>#{order.masterOrderId || order.id}</span>
                            <span className="text-xs font-bold text-slate-900">{order.customerShopName || order.customerName}</span>
                            <span className="rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase text-amber-950">Finished Stock Change</span>
                          </div>
                          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-slate-900">
                            <div className="flex flex-wrap gap-x-4 gap-y-1">
                              <span className="font-semibold">Ready stock: <strong className="font-mono font-black">{request.readyStockQty} pcs</strong></span>
                              <span className="font-semibold">Pieces requiring change: <strong className="font-mono font-black text-amber-900">{changedQty} pcs</strong></span>
                            </div>
                            {request.items?.filter(item => (Number(item.changeQuantity ?? item.quantity) || 0) > 0).map(item => (
                              <p key={item.id || item.modelNumber} className="mt-1 text-[11px]">{item.productName || item.modelNumber}: <strong>{item.changeQuantity ?? item.quantity} pcs to change</strong></p>
                            ))}
                          </div>
                          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-900">
                            <span className="whitespace-pre-wrap break-words text-slate-800">{request.notes || 'No finish-stock change note provided.'}</span>
                          </div>
                        </div>
                        <button type="button" onClick={() => { setSelectedFinishedStockOrder(order); setFinishedJvNumberInput(''); setFinishedJvError(''); }} className="inline-flex shrink-0 items-center justify-center self-end rounded-xl bg-amber-700 px-4 py-2.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-amber-800 lg:self-center">
                          Verify &amp; Post Finished Stock JV
                        </button>
                      </article>
                    );
                  })}
                </section>
              )}
              {!ordersFeedError && activeNavTab === 'finished_stock_change' && accountingOrderCounts.finishedStockChangePending === 0 && <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">No Stock Change JV entries are pending.</div>}
              {activeNavTab === 'pcb_mount_pending' && pendingPcbMountingJournals.length === 0 && <div className="rounded-xl bg-slate-50 p-8 text-center text-sm text-slate-500">No PCB Mount JV actions are pending.</div>}
            </div>
          )}

          {/* Tab 4: Billing Pending */}
          {activeNavTab === 'billing' && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Commercial Tax Billing & Invoice Clearance Queue</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">{billingPendingOrders.length} loaded of {accountingOrderCounts.billingPending || billingPendingOrders.length} total</p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto px-3 py-1 bg-blue-50 text-blue-800 border border-blue-200 rounded-full text-xs font-bold leading-tight">
                  {accountingOrderCounts.billingPending} Invoices Pending
                </span>
              </div>

              {!ordersFeedError && accountingOrderCounts.billingPending === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2" />
                  No orders currently awaiting tax invoices.
                </div>
              ) : (
                <div className="space-y-3">
                  {billingPendingOrders
                    .filter(o => matchesSearch(o.masterOrderId) || matchesSearch(o.customerShopName) || matchesSearch(o.customerName))
                    .map((order, orderIndex) => {
                      const activeItems = (order.items || []).filter(i => !i.isRejected && i.status !== 'rejected' && !i.rejected);
                      const rejectedItems = (order.items || []).filter(i => Boolean(i.isRejected || i.status === 'rejected' || i.rejected));
                      const deliverableQty = calculateOrderDeliverableQty(order);
                      const itemReadyStockQty = activeItems.reduce((sum, item) => sum + (Number(item.readyStockQty) || 0), 0);
                      const readyStockDisplayQty = itemReadyStockQty || Number(order.readyStockQty) || 0;
                      const itemProducedQty = activeItems.reduce((sum, item) => sum + (Number(item.issuedQuantity ?? item.actualIssuedQty ?? item.producedQuantity) || 0), 0);
                      const producedDisplayQty = itemProducedQty || Number(order.producedQty ?? order.materialIssuedQty ?? order.stockJournalQuantity) || 0;
                      const reportedProducedQty = order.productionReportedQty == null ? undefined : Number(order.productionReportedQty);
                      const approvedPayment = getApprovedPiPaymentBreakdown(order);
                      const paymentMode = String(approvedPayment?.paymentMode || '').toLowerCase();
                      const paymentLabel = paymentMode === 'split'
                        ? `Split · Bank ${Number(approvedPayment?.bankPercent ?? 50)}% / Cash ${100 - Number(approvedPayment?.bankPercent ?? 50)}%`
                        : paymentMode ? paymentMode.charAt(0).toUpperCase() + paymentMode.slice(1) : 'Payment terms not recorded';
                      const money = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
                      const revisionBlocked = !isQuantityRevisionBillable(order);
                      const mixedBillingBlocked = revisionBlocked || Boolean((order as any).mixedPartOrderIds && (order as any).mixedBillingReady !== true);

                      return (
                        <div key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className={`${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(order))} accounting-card-neutral py-4 px-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl`}>
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`text-xs font-bold font-mono text-blue-800 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                                #{order.masterOrderId || order.id}
                              </span>
                              <span className="text-xs font-bold text-slate-900">{order.customerShopName || order.customerName}</span>
                              <span className="text-[11px] text-slate-500">📍 {order.customerCity || order.city || 'Surat'}</span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500 text-slate-950">
                                Billing Required for Clearance
                              </span>
                              {rejectedItems.length > 0 && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200">
                                  {rejectedItems.length} Rejected Excluded
                                </span>
                              )}
                            </div>
                            {(order as any).accountingReviewNotice && (
                              <div role="status" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-950">
                                <strong>Order revision requires review:</strong> {(order as any).accountingReviewNotice}
                              </div>
                            )}

                            <div data-theme-surface-level="3" className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs bg-slate-50 p-2.5 rounded-xl border border-slate-200/60 font-medium">
                              <div>Source: <strong className="text-slate-900">{order.factoryDivision === 'RAW_MATERIAL' || order.orderType === 'SKD' ? 'SKD Line (Packing)' : 'Production Line (QC)'}</strong></div>
                              <div>Ready Stock: <strong className="text-blue-700">{readyStockDisplayQty}</strong></div>
                              <div>Produced: <strong className="text-purple-700">{producedDisplayQty}</strong></div>
                              {Number.isFinite(reportedProducedQty) && <div>Actual Reported: <strong className="text-indigo-700">{reportedProducedQty}</strong></div>}
                              <div>Deliverable: <strong className="text-amber-900 font-bold">{deliverableQty} units</strong></div>
                            </div>
                            {approvedPayment && (
                              <div className="grid grid-cols-2 gap-x-3 gap-y-1 rounded-xl border border-blue-300 bg-blue-50/80 px-3 py-2 text-xs font-bold text-slate-950 sm:grid-cols-5">
                                <div className="col-span-2 sm:col-span-1"><span className="mr-1 text-[10px] font-black uppercase text-blue-900">PI Payment:</span><strong className="font-black">{paymentLabel}</strong></div>
                                <div>Cash: <strong className="font-mono font-black">{money(approvedPayment.cashAmount)}</strong></div>
                                <div>Bank: <strong className="font-mono font-black">{money(approvedPayment.bankAmount)}</strong></div>
                                <div>Total: <strong className="font-mono font-black">{money(approvedPayment.totalAmount)}</strong></div>
                                <div className="col-span-2 sm:col-span-1">Billing Check: <strong className="font-mono font-black text-blue-950">{money(approvedPayment.billingComparableTotal)}</strong></div>
                              </div>
                            )}
                            {order.productionRequisitionNotes && (
                            <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                              <strong className="inline text-[10px] uppercase tracking-wide">{order.productionRequisitionNoteBy || getInstructionAuthor(order, order.productionRequisitionNotes, 'PRODUCTION_STOCK_CHECK') || 'Legacy record'} (Stock): </strong>
                              <span className="whitespace-pre-wrap break-words">{order.productionRequisitionNotes}</span>
                            </div>
                          )}
                          {order.assemblyNotes && (
                              <div className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
                                <strong className="inline text-[10px] uppercase tracking-wide">{getInstructionAuthor(order, order.assemblyNotes, 'PRODUCTION_TO_QC') || 'Legacy record'} (Production): </strong>
                                <span className="whitespace-pre-wrap break-words">{order.assemblyNotes}</span>
                              </div>
                            )}
                          </div>

                          <button
                            disabled={mixedBillingBlocked}
                            onClick={() => {
                              if (order.quantityRevision && order.invoiceNumber) {
                                handleOpenEditBillingModal(order); return;
                              }
                              setSelectedOrderForBilling(order);
                              setInvoiceNumber('');
                              setInvoiceAmount('');
                              const expectedPayments = getPiBillingPaymentExpectation(getApprovedPiPaymentBreakdown(order));
                              setBillingPaymentInput(expectedPayments
                                ? { cashAmount: String(expectedPayments.cashAmount), bankAmount: String(expectedPayments.bankAmount) }
                                : { cashAmount: '', bankAmount: '' });
                              setOrderReferenceAmount(deliverableQty * 450);
                              setInvoicePdfUrl('');
                              setInvoiceFileName('');
                              setIsSplitDelivery(false);
                              setSplitQuantity(deliverableQty.toString());
                              setBillingErrorMessage('');
                              setBillingSuccessMessage('');
                              setBillingMismatchPrompt(null);
                              setForceBillingSave(false);
                            }}
                            className="px-4 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-xs cursor-pointer disabled:cursor-not-allowed disabled:bg-slate-400 flex items-center gap-1.5 shrink-0"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>{revisionBlocked ? 'Quantity Revision Pending' : mixedBillingBlocked ? 'Waiting for Both Parts' : order.quantityRevision && order.invoiceNumber ? 'Edit Billing Details' : 'View Matrix & Add Invoice'}</span>
                          </button>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>
          )}

          {/* Tab 5: PI Revision History */}
          {((activeNavTab === 'pi_revisions' && !isOrderMonthLoaded && !ordersFeedError)
            || (activeNavTab === 'inquiry_pi_revisions' && !loadedFeeds.inquiries)) && <p role="status" className="p-4 text-sm">Loading monthly PI history…</p>}
          {((activeNavTab === 'pi_revisions' && isOrderMonthLoaded) || (activeNavTab === 'inquiry_pi_revisions' && loadedFeeds.inquiries)) && (
            <div className="p-1 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Proforma Invoice History & Version Chains</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">
                    {activeNavTab === 'inquiry_pi_revisions'
                      ? `${doneInquiryPis.length} loaded of ${inquiryPiDoneTotal || doneInquiryPis.length} total`
                      : `${ordersWithRevisions.length} loaded of ${accountingOrderCounts.piRevisions || ordersWithRevisions.length} total`}
                  </p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto rounded-full bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-800 leading-tight">
                  {activeNavTab === 'inquiry_pi_revisions' ? 'Inquiry PI Revision History' : 'Order PI Revision History'}
                </span>
              </div>

              {/* Inquiry PIs Section (shown in 'all' or 'inquiries') */}
              {activeNavTab === 'inquiry_pi_revisions' && inquiryPiDoneTotal > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-amber-600" />
                      Issued Inquiry Estimate PIs ({inquiryPiDoneTotal})
                    </span>
                  </div>
                  <div className="space-y-2">
                    {doneInquiryPis
                      .filter(i => matchesSearch(i.id) || matchesSearch(i.customerShopName) || matchesSearch(i.customerName) || matchesSearch(i.city))
                      .map((inq) => {
                        const isVerified = inq.inquiryPiStatus === 'VERIFIED' || inq.inquiryPiStatus === 'ACCEPTED';
                        const isRejected = inq.inquiryPiStatus === 'REJECTED';
                        return (
                          <div key={inq.id} id={`inquiry-pi-card-${inq.id}`} data-theme-order-card="true" data-vista-accounting-inquiry-card="true" className="rounded-xl border border-amber-300 accounting-card-neutral px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-x-2 gap-y-1 flex-wrap sm:flex-nowrap min-w-0">
                                <span className="text-xs font-mono font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded-md border border-amber-200">
                                  #{inq.id}
                                </span>
                                <span className="text-xs font-bold text-slate-900 truncate">{inq.customerShopName || inq.customerName || 'B2B Client'}</span>
                                {inq.wonOrderId && <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded px-1.5 py-0.5">Converted to #{inq.wonOrderId}</span>}
                                <span className="text-[11px] text-slate-500">📍 {inq.city || 'Surat'}</span>
                                {isVerified ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    <span>✓ Accepted by Sales Rep</span>
                                  </span>
                                ) : isRejected ? (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
                                    <AlertCircle className="w-3 h-3 text-rose-600" />
                                    <span>Returned for revision</span>
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-blue-600" />
                                    <span>⏳ Shared with Sales Rep (Review Pending)</span>
                                  </span>
                                )}
                              </div>
                             </div>

                            <div className="flex w-full sm:w-auto items-center gap-1.5 sm:gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setPiInitialSnapshot(null);
                                  setInquiryPiPaymentBreakdown(null);
                                  setSelectedInquiryForPi(inq);
                                  setInquiryPiFile('');
                                  setInquiryPiFileName('');
                                  setInquiryPiNotes(inq.inquiryPiNotes || inq.inquiryPiInstructions || '');
                                }}
                                className="flex flex-1 sm:flex-none justify-center items-center whitespace-nowrap px-2 sm:px-3.5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg sm:rounded-xl shadow-xs cursor-pointer gap-1 sm:gap-1.5"
                                title="Upload a new Inquiry PI revision"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Upload New Revision</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setViewingInquiryRevision(inq)}
                                className="flex flex-1 sm:flex-none justify-center items-center whitespace-nowrap px-2 sm:px-3.5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg sm:rounded-xl shadow-xs cursor-pointer gap-1 sm:gap-1.5"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>View Full Revision Chain</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Order PIs Section (shown in 'all' or 'orders') */}
              {activeNavTab === 'pi_revisions' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-indigo-600" />
                      Factory Order PI Revisions ({accountingOrderCounts.piRevisions})
                    </span>
                  </div>

                  {!ordersFeedError && accountingOrderCounts.piRevisions === 0 ? (
                    <div className="p-8 text-center text-slate-400 text-sm bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                      No Order PI revisions recorded yet.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {ordersWithRevisions
                        .filter(o => matchesSearch(o.masterOrderId) || matchesSearch(o.customerShopName) || matchesSearch(o.customerName))
                        .map((order, orderIndex) => {
                          const isApproved = order.piStatus === 'PI_APPROVED';
                          return (
                            <div key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className={`${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(order))} accounting-card-neutral px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl`}>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-x-2 gap-y-1 flex-wrap sm:flex-nowrap min-w-0">
                                  <span className={`text-xs font-bold font-mono text-indigo-800 bg-indigo-50 border border-indigo-200/80 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                                    #{order.masterOrderId || order.id}
                                  </span>
                                  <span className="text-xs font-bold text-slate-900">{order.customerShopName || order.customerName}</span>
                                  <span className="text-[11px] text-slate-500">📍 {order.customerCity || order.city || 'Surat'}</span>
                                  {isApproved ? (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                                      <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                      <span>✓ Accepted by Sales Rep</span>
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
                                      <Clock className="w-3 h-3 text-blue-600" />
                                      <span>⏳ Shared with Sales Rep (Review Pending)</span>
                                    </span>
                                  )}
                                </div>
                               </div>

                              <div className="flex w-full sm:w-auto items-center gap-1.5 sm:gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPiInitialSnapshot(null);
                                    setSelectedOrderForPi(order);
                                setPiPaymentBreakdown(null);
                                    setPiFileUrl('');
                                    setPiFileName('');
                                    setAccountingMessage(order.piInstructions || '');
                                    setPiChangeReason('');
                                  }}
                                  className="flex flex-1 sm:flex-none justify-center items-center whitespace-nowrap px-2 sm:px-3.5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg sm:rounded-xl shadow-xs cursor-pointer gap-1 sm:gap-1.5"
                                  title="Upload new updated PI revision for this order"
                                >
                                  <Plus className="w-3.5 h-3.5 text-slate-950" />
                                  <span>Upload New Revision</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openOrderRevisionHistory(order)}
                                  disabled={revisionHistoryLoadingOrderId === order.id}
                                  className="flex flex-1 sm:flex-none justify-center items-center whitespace-nowrap px-2 sm:px-3.5 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg sm:rounded-xl 
shadow-xs cursor-pointer gap-1 sm:gap-1.5"
                                >
                                  <Layers className="w-3.5 h-3.5" />
                                  <span>{revisionHistoryLoadingOrderId === order.id ? 'Loading revisions…' : 'View Full Revision Chain'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              )}

              {accountingOrderCounts.piRevisions === 0 && inquiryPiDoneTotal === 0 && (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <Layers className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No PI revisions have been recorded yet.
                </div>
              )}
            </div>
          )}

          {/* Tab 6: Stock Journal History (The Permanent Ledger) */}
          {((activeNavTab === 'jv_history' && !loadedFeeds.material)
            || (activeNavTab === 'finished_stock_history' && !loadedFeeds.finished)
            || (activeNavTab === 'pcb_mount_history' && !loadedFeeds.pcb)) && <p role="status" className="p-4 text-sm">Loading monthly stock history…</p>}
          {((activeNavTab === 'jv_history' && loadedFeeds.material)
            || (activeNavTab === 'finished_stock_history' && loadedFeeds.finished)
            || (activeNavTab === 'pcb_mount_history' && loadedFeeds.pcb)) && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">Permanent Stock Journal (JV) Consumption Ledger</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">
                    {activeNavTab === 'pcb_mount_history'
                      ? `${postedPcbMountCount} history entries of ${mountPcbHistoryTotal || postedPcbMountCount} total`
                      : activeNavTab === 'finished_stock_history'
                      ? `${finishedStockHistoryList.length} loaded of ${finishedStockJvTotal} total`
                      : `${jvHistoryList.length} loaded of ${stockJvTotal} total`}
                  </p>
                </div>
              </div>

              {activeNavTab === 'pcb_mount_history' && pcbMountingJournals.some(row => ['POSTED', 'REVERSED', 'CANCELLED'].includes(row.status)) && (
                <div className="space-y-3.5">
                  <div className="px-0.5"><h3 className="font-bold text-sm sm:text-base text-slate-900">PCB Mounting Usage Journal History</h3><p className="text-xs text-slate-600">Posted, cancelled, and reversed PCB mounting stock journal entries.</p></div>
                  {pcbMountingJournals.filter(row => ['POSTED', 'REVERSED', 'CANCELLED'].includes(row.status)).map(journal => <article id={`order-card-pcb-history-${journal.id}`} data-order-id={journal.sourceVoucherNo || journal.id} data-theme-order-card="true" key={journal.id} className="rounded-2xl border pcb-journal-theme-outline bg-white p-4 sm:p-5 space-y-2.5 accounting-card-neutral"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="font-mono text-base sm:text-lg text-slate-900">{journal.sourceVoucherNo}</strong><span className="text-xs sm:text-sm text-slate-600">{journal.partyName} · {journal.date} · {journal.status} · {journal.postedAt ? new Date(journal.postedAt).toLocaleString('en-IN') : ''}</span></div>{renderPcbMountingJournalUsage(journal)}</article>)}
                </div>
              )}
              {(activeNavTab === 'jv_history' ? jvHistoryList : activeNavTab === 'finished_stock_history' ? finishedStockHistoryList : []).length === 0 && !(activeNavTab === 'pcb_mount_history' && pcbMountingJournals.some(row => ['POSTED', 'REVERSED', 'CANCELLED'].includes(row.status))) ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No stock journal entries posted in ledger yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {(activeNavTab === 'pcb_mount_history' ? [] : activeNavTab === 'finished_stock_history' ? finishedStockHistoryList : jvHistoryList)
                    .filter(jv => {
                      if (!matchesSearch(jv.jvNumber) && !matchesSearch(jv.masterOrderId) && !matchesSearch(jv.customerShopName)) return false;
                      return true;
                    })
                    .map((jv) => (
                      <div key={jv.id} data-theme-order-card="true" data-vista-accounting-ledger-card="true" className={`rounded-xl border-2 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${jv.recordType === 'FINISHED_STOCK_CHANGE' ? 'border-amber-300' : jv.recordType === 'PCB_MOUNTING_USAGE' ? 'border-violet-300' : 'border-cyan-300'} accounting-card-neutral`}>
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-xs font-bold font-mono border px-2 py-0.5 rounded-md ${jv.recordType === 'PCB_MOUNTING_USAGE' ? 'pcb-journal-theme-badge' : 'text-purple-800 bg-purple-50 border-purple-200/80'}`}>
                              {jv.jvNumber}
                            </span>
                            <span className="text-xs font-bold text-slate-900">Order #{jv.masterOrderId}</span>
                            <span className="text-[11px] text-slate-500">{jv.customerShopName} ({jv.customerCity || 'Surat'})</span>
                          </div>
                          <span className={jv.recordType === 'FINISHED_STOCK_CHANGE' ? 'inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase text-amber-900' : jv.recordType === 'PCB_MOUNTING_USAGE' ? 'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-black uppercase pcb-journal-theme-badge' : 'inline-flex rounded-full bg-cyan-100 px-2 py-0.5 text-[10px] font-black uppercase text-cyan-900'}>
                            {jv.recordType === 'FINISHED_STOCK_RECEIPT' ? 'Finished stock receipt' : jv.recordType === 'FINISHED_STOCK_CHANGE' ? 'Finished stock change' : jv.recordType === 'PCB_MOUNTING_USAGE' ? 'PCB mounting usage' : jv.recordType === 'MATERIAL_RETURN_CORRECTION' ? 'Material return correction' : 'Material issue'}
                          </span>
                          <p className="text-xs text-slate-600">{jv.notes || 'Raw materials issued to production assembly'}</p>
                          {jv.finishedStockChangeNotes && (
                            <div className="max-w-3xl rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
                              <strong className="inline text-[10px] uppercase tracking-wide">{resolveStockJvInstructionAuthor(jv, 'FINISHED_STOCK_CHANGE')} (Finish): </strong>
                              <span className="whitespace-pre-wrap break-words">{jv.finishedStockChangeNotes}</span>
                            </div>
                          )}
                          {jv.productionRequisitionNotes && (
                            <div className="max-w-3xl rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-950">
                              <strong className="inline text-[10px] uppercase tracking-wide">{resolveStockJvInstructionAuthor(jv, 'PRODUCTION_STOCK_CHECK')} (Stock): </strong>
                              <span className="whitespace-pre-wrap break-words">{jv.productionRequisitionNotes}</span>
                            </div>
                          )}
                          <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                            <span>Posted: {jv.formattedDate || jv.date}</span>
                            <span>By: {jv.postedBy}</span>
                            <span>Total Units: <strong className="text-slate-800">{jv.totalQuantity} pcs</strong></span>
                          </div>
                        </div>

                        <button
                          onClick={() => setSelectedJvForVoucher(jv)}
                          data-accounting-card-action="secondary"
                          className="px-3.5 py-2 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
                        >
                          <Eye className="w-3.5 h-3.5 shrink-0" />
                          <span>View JV Voucher</span>
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 7: Billing Detail History (Tax Invoice Registry & In-Place Editing) */}
          {['billing_history', 'delivery_with_bill'].includes(activeNavTab) && !isOrderMonthLoaded && !ordersFeedError && (
            <p role="status" className="p-4 text-sm">Loading monthly history…</p>
          )}
          {activeNavTab === 'billing_history' && isOrderMonthLoaded && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm sm:text-base text-slate-900">7. Billing Detail History (Tax Invoice Registry)</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">{completedBillingOrders.length} loaded of {accountingOrderCounts.billingHistory || completedBillingOrders.length} total</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-full text-xs font-bold font-mono">
                    {accountingOrderCounts.billingHistory} Invoices Billed
                  </span>
                  <span className="px-2.5 py-1 bg-blue-50 text-blue-900 border border-blue-200 rounded-full text-xs font-bold font-mono">
                    Total: ₹{accountingOrderCounts.billingTotalAmount.toLocaleString('en-IN')}
                  </span>
                  {hasBillingHistorySearch && (
                    <>
                      <span className="px-2.5 py-1 bg-amber-50 text-amber-900 border border-amber-200 rounded-full text-xs font-bold font-mono">
                        Search results: {filteredBillingHistoryOrders.length} invoices
                      </span>
                      <span className="px-2.5 py-1 bg-violet-50 text-violet-900 border border-violet-200 rounded-full text-xs font-bold font-mono">
                        Filtered total: ₹{filteredBillingHistoryTotal.toLocaleString('en-IN')}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {!ordersFeedError && accountingOrderCounts.billingHistory === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No billing records completed yet. Orders submitted from <strong>4. Billing Pending</strong> will appear here.
                </div>
              ) : (
                <div data-theme-surface-level="2" className="border border-slate-200 rounded-2xl overflow-hidden bg-white shadow-2xs">
                  <MatrixScrollContainer minWidth="min-w-[1000px]">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead data-theme-surface-level="3" className="bg-slate-100/90 text-slate-700 font-black text-[10px] uppercase border-b border-slate-200 sticky top-0 z-10 shadow-3xs">
                        <tr>
                          <th className="p-3">Order #</th>
                          <th className="p-3">Customer & City</th>
                          <th className="p-3">Tax Invoice #</th>
                          <th className="p-3">Invoice Date</th>
                          <th className="p-3 text-right">Billed Qty</th>
                          <th className="p-3 text-right">Total Amount (₹)</th>
                          <th className="p-3 text-center">Invoice Doc</th>
                          <th className="p-3">Billing Notes</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredBillingHistoryOrders
                          .map((order, orderIndex) => {
                            const invAmt = Number(order.invoiceAmount || order.finalInvoiceAmount || order.billedAmount || order.totalAmount) || 0;
                            const deliverableQty = calculateOrderDeliverableQty(order);
                            const hasPdf = Boolean(order.invoicePdfUrl);

                            return (
                              <tr key={order.id} id={`order-card-${order.id}`} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className={`${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(order))} accounting-card-neutral hover:bg-slate-100 transition-colors`}>
                                <td className="p-3 font-mono font-bold">
                                  <button
                                    type="button"
                                    onClick={() => setInspectingOrder(order)}
                                    className={`text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300/80 px-2 py-0.5 rounded-md cursor-pointer transition-colors ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}
                                    title="Click to inspect order"
                                  >
                                    #{order.masterOrderId || order.id}
                                  </button>
                                </td>
                                <td className="p-3">
                                  <span className="font-bold text-slate-900 block truncate max-w-[180px]">
                                    {order.customerShopName || order.customerName}
                                  </span>
                                  <span className="text-[10px] text-slate-500 block truncate">
                                    📍 {order.customerCity || order.city || 'Surat'}
                                  </span>
                                </td>
                                <td className="p-3 font-mono">
                                  <span className="font-bold text-blue-900 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md text-xs inline-block">
                                    {order.invoiceNumber || 'INV-PENDING'}
                                  </span>
                                </td>
                                <td className="p-3 font-mono text-slate-600 whitespace-nowrap">
                                  {order.invoiceDate || order.date || '-'}
                                </td>
                                <td className="p-3 text-right font-mono font-bold text-slate-800">
                                  {deliverableQty} pcs
                                </td>
                                <td className="p-3 text-right font-mono font-black text-slate-950 text-sm whitespace-nowrap">
                                  ₹{invAmt.toLocaleString('en-IN')}
                                </td>
                                <td className="p-3 text-center">
                                  {hasPdf ? (
                                    <button
                                      type="button"
                                      onClick={() => openDocumentViewer({
                                        url: order.invoicePdfUrl!,
                                        title: `Tax Invoice #${order.invoiceNumber || 'Final'} - Order #${order.masterOrderId || order.id}`,
                                        customerName: order.customerShopName || order.customerName,
                                        documentType: 'INVOICE'
                                      })}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-lg text-[11px] font-bold cursor-pointer transition-colors shadow-3xs"
                                      title="View attached tax invoice document"
                                    >
                                      <FileText className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>View PDF</span>
                                    </button>
                                  ) : (
                                    <span className="text-[10px] text-slate-400 italic">No PDF</span>
                                  )}
                                </td>
                                <td className="p-3 text-slate-600 max-w-[200px]">
                                  <span className="block truncate text-[11px]" title={order.billingNotes || '-'}>
                                    {order.billingNotes || '-'}
                                  </span>
                                </td>
                                <td className="p-3 text-right">
                                  <div className="flex items-center justify-end gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditBillingModal(order)}
                                      className="px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 active:scale-95 text-slate-950 rounded-xl text-xs font-bold shadow-3xs flex items-center gap-1 cursor-pointer transition-all"
                                      title="Edit submitted billing details"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setInspectingOrder(order)}
                                      data-accounting-card-action="secondary"
                                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl cursor-pointer transition-colors"
                                      title="Inspect Order Details"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </MatrixScrollContainer>
                </div>
              )}
            </div>
          )}

          {/* Tab 8: Delivery & Dispatch */}
          {(activeNavTab === 'delivery_without_bill' || (activeNavTab === 'delivery_with_bill' && isOrderMonthLoaded)) && (
            <div className="px-0 py-0.5 sm:p-4 md:p-6 space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100">
                <div>
                  <h2 className="font-bold text-sm text-slate-900">8. Commercial Transport & Dispatch Audit</h2>
                  <p className="text-[11px] text-slate-500 font-medium opacity-75">
                    {activeNavTab === 'delivery_with_bill'
                      ? `${deliveryWithBillLoadedCount} loaded of ${deliveryWithBillTotal} total`
                      : `${deliveryWithoutBillLoadedCount} loaded of ${deliveryWithoutBillTotal} total`}
                  </p>
                </div>
                <span className="inline-flex items-center justify-center text-center shrink-0 w-auto px-3 py-1 bg-rose-50 text-rose-800 border border-rose-200 rounded-full text-xs font-bold leading-tight">
                  {activeNavTab === 'delivery_with_bill' ? deliveryWithBillTotal : deliveryWithoutBillTotal} Shipments
                </span>
              </div>

              {!ordersFeedError && visibleDeliveryOrders.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-sm">
                  <Truck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  No shipments currently in dispatch transit.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleDeliveryOrders
                    .filter(o => matchesSearch(o.masterOrderId) || matchesSearch(o.customerShopName) || matchesSearch(o.invoiceNumber))
                    .map((order, orderIndex) => (
                      <div key={order.id} id={`order-card-${order.id}`} data-order-id={order.masterOrderId || order.id} data-theme-order-card="true" {...getOrderCardStateAttributes(order)} className={`${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(order))} accounting-card-neutral py-4 px-3 flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-xl`}>
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`text-xs font-bold font-mono text-rose-800 bg-rose-50 border border-rose-200/80 px-2 py-0.5 rounded-md ${isOrderCancelled(order) ? 'cancelled-order-id' : ''}`}>
                              #{order.masterOrderId || order.id}
                            </span>
                            <span className="text-xs font-bold text-slate-900">{order.customerShopName || order.customerName}</span>
                            <span className="text-[11px] text-slate-500">📍 {order.customerCity || order.city || 'Surat'}</span>
                            {order.invoiceNumber ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                Invoice #{order.invoiceNumber} (₹{order.invoiceAmount?.toLocaleString('en-IN')})
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                Pending Formal Invoice
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-medium">
                            <span>Transporter: <strong className="text-slate-900">{order.transporterName || '—'}</strong></span>
                            <span>LR Number: <strong className="text-slate-900 font-mono">{order.lrNumber || '—'}</strong></span>
                            <span>Status: <strong className="text-slate-900">{order.factoryStage === 'completed' ? 'Delivered ✓' : 'In Transit'}</strong></span>
                          </div>
                        </div>

                        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:shrink-0">
                          {order.biltyPhoto && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: order.biltyPhoto!,
                                title: 'Transport Bilty / LR Document',
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'BILTY'
                              })}
                              data-accounting-card-action="secondary"
                              className="px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>View Bilty</span>
                            </button>
                          )}
                          {order.parcelLabelPhoto && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: order.parcelLabelPhoto!,
                                title: 'Dispatch Parcel Box Label',
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'PARCEL'
                              })}
                              data-accounting-card-action="secondary"
                              className="px-3 py-1.5 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              <span>View Parcel</span>
                            </button>
                          )}
                          {order.invoicePdfUrl && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: order.invoicePdfUrl!,
                                title: `Tax Invoice #${order.invoiceNumber || 'Final'}`,
                                orderId: order.id,
                                customerName: order.customerShopName || order.customerName,
                                documentType: 'INVOICE'
                              })}
                              data-accounting-card-action="secondary"
                              className="px-3 py-1.5 text-xs font-bold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-300 rounded-xl flex items-center justify-center gap-1 cursor-pointer transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 shrink-0" />
                              <span>View Invoice</span>
                            </button>
                          )}
                          <button
                            onClick={() => setInspectingOrder(order)}
                            data-theme-button="secondary"
                            data-accounting-card-action="secondary"
                            className="px-3 py-1.5 text-xs font-bold rounded-xl border flex items-center justify-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5 shrink-0" />
                            <span>Details</span>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}


        </div>
      </div>

      {/* ========================================================
          MODAL 1: Upload Inquiry Estimate PI
          ======================================================== */}
      {selectedInquiryForPi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-4 pt-12 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-[calc(100vw-8px)] sm:max-w-3xl rounded-xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[calc(100dvh-3.5rem)] sm:max-h-[92vh] flex flex-col">
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 data-theme-foreground="navigation" className="font-extrabold text-sm sm:text-base text-white truncate">
                    Estimate Proforma Invoice (PI) - Inquiry #{selectedInquiryForPi.id}
                  </h3>
                  <p data-theme-foreground="navigation" className="text-[11px] text-amber-300 font-mono truncate opacity-95">
                    Client: {selectedInquiryForPi.customerShopName || selectedInquiryForPi.companyName || selectedInquiryForPi.customerName}
                  </p>
                </div>
              </div>
              <button onClick={() => setSelectedInquiryForPi(null)} data-theme-button="close" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-1.5 sm:p-5 space-y-2 sm:space-y-4 overflow-y-auto flex-1">
              {/* Production Line Aligned Master Order Item Matrix View */}
              <ProformaInvoiceMatrixView
                title="Estimate Proforma Invoice (PI)"
                referenceId={selectedInquiryForPi.id}
                customerName={selectedInquiryForPi.customerName}
                customerShopName={selectedInquiryForPi.customerShopName || selectedInquiryForPi.companyName}
                customerCity={selectedInquiryForPi.city}
                customerMobile={selectedInquiryForPi.customerMobile || selectedInquiryForPi.customerPhone}
                salesRepName={selectedInquiryForPi.salesRepName}
                date={selectedInquiryForPi.date}
                time={selectedInquiryForPi.time}
                statusBadge={selectedInquiryForPi.inquiryPiStatus || 'ESTIMATE PI PENDING'}
                shareMessage={formatPiSplitShareMessage((selectedInquiryForPi as any).inquiryPiPaymentBreakdown, getPiShareMessageContext(selectedInquiryForPi))}
                items={inquiryPiItems}
                showQuotedPrice
                terms={[selectedInquiryForPi.orderInstructions, selectedInquiryForPi.shareInstructions, selectedInquiryForPi.message, selectedInquiryForPi.inquiryPiInstructions].filter(Boolean).filter((value, index, rows) => rows.indexOf(value) === index).join('\n')}
              />

              <form onSubmit={handleSubmitInquiryPi} className="space-y-4 pt-2 border-t border-slate-100">
                {inquiryPiSuccess && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-bold">
                    {inquiryPiSuccess}
                  </div>
                )}

                <InternalProformaInvoiceGenerator
                  key={`${selectedInquiryForPi.id}-${piInitialSnapshot?.revisionSourceId || 'new'}`}
                  accountingCalculations
                  referenceId={String(selectedInquiryForPi.id)}
                  initialSnapshot={piInitialSnapshot}
                  party={selectedInquiryForPi.customerShopName || selectedInquiryForPi.companyName || selectedInquiryForPi.customerName || ''}
                  mobile={selectedInquiryForPi.customerMobile || selectedInquiryForPi.customerPhone}
                  customerState={String((selectedInquiryForPi as any).customerState || (selectedInquiryForPi as any).state || (selectedInquiryForPi as any).address || '')}
                  customerCity={String((selectedInquiryForPi as any).city || '')}
                  items={inquiryPiItems}
                  onDraftChange={() => { if (inquiryPiPaymentBreakdown?.generatorSnapshot) { setInquiryPiFile(''); setInquiryPiFileName(''); setInquiryPiPaymentBreakdown(null); } }}
                  onGenerated={(image, filename, breakdown) => { setInquiryPiFile(image); setInquiryPiFileName(filename); setInquiryPiPaymentBreakdown(breakdown || null); }}
                />
                {memberUser?.canUploadExternalPi === true && <>
                <RichWhatsAppPasteBox
                  compact
                  label="Upload Estimate PI Document (PDF / Scan / Excel Paste)"
                  required={true}
                  accentColor="amber"
                  fileUrl={inquiryPiFile}
                  fileName={inquiryPiFileName}
                  onFileSelect={(url, name) => {
                    setInquiryPiFile(url);
                    setInquiryPiFileName(name);
                    setInquiryPiPaymentBreakdown(null);
                  }}
                  placeholderText="Paste copied Excel table (Ctrl+V), paste screenshot image, drop file, or choose file..."
                />
                {inquiryPiFile && !inquiryPiPaymentBreakdown?.generatorSnapshot &&
                  <ManualPiPaymentFields value={inquiryPiPaymentBreakdown} onChange={setInquiryPiPaymentBreakdown} />}
                </>}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Commercial Notes / Terms</label>
                  <textarea
                    rows={2}
                    value={inquiryPiNotes}
                    onChange={(e) => setInquiryPiNotes(e.target.value)}
                    placeholder="e.g. Valid for 15 days, GST extra at 18%"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  
/>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelectedInquiryForPi(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={inquiryPiSubmitting || !inquiryPiFile}
                    className="px-5 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {inquiryPiSubmitting ? 'Uploading...' : 'Confirm & Save Estimate PI'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: Create Master Order PI / Immutable Revision
          ======================================================== */}
      {selectedOrderForPi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-12 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-3xl rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150 max-h-[calc(100dvh-3.5rem)] sm:max-h-[92vh] flex flex-col">
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <Plus className="w-5 h-5 text-amber-400 shrink-0" />
                <div className="min-w-0">
                  <h3 data-theme-foreground="navigation" className="font-extrabold text-sm sm:text-base text-white">
                    Proforma Invoice (PI)
                  </h3>
                </div>
              </div>
              <button onClick={() => setSelectedOrderForPi(null)} data-theme-button="close" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-2 sm:p-3 space-y-2 sm:space-y-3 overflow-y-auto flex-1" style={{ scrollbarWidth: 'thin' }}>
              {/* Production Line Aligned Master Order Item Matrix View */}
              <ProformaInvoiceMatrixView
                title="Proforma Invoice (PI)"
                referenceId={selectedOrderForPi.masterOrderId || selectedOrderForPi.id}
                customerName={selectedOrderForPi.customerName}
                customerShopName={selectedOrderForPi.customerShopName || selectedOrderForPi.shopName}
                customerCity={selectedOrderForPi.customerCity || selectedOrderForPi.city}
                customerMobile={selectedOrderForPi.customerMobile}
                salesRepName={selectedOrderForPi.salesRepName}
                date={selectedOrderForPi.date}
                time={selectedOrderForPi.time}
                statusBadge={selectedOrderForPi.piStatus || 'PI IN PROGRESS'}
                shareMessage={formatPiSplitShareMessage(getApprovedPiPaymentBreakdown(selectedOrderForPi), getPiShareMessageContext(selectedOrderForPi))}
                items={selectedOrderForPi.items || []}
                showQuotedPrice
                terms={[selectedOrderForPi.piInstructions, ...getOrderInstructionHistory(selectedOrderForPi).map(entry => entry.instruction), accountingMessage].filter(Boolean).filter((value, index, rows) => rows.indexOf(value) === index).join('\n')}
              />

              <form onSubmit={handleCreatePiRevision} className="space-y-4 pt-2 border-t border-slate-100">
                {piSuccessMessage && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-bold">
                    {piSuccessMessage}
                  </div>
                )}
                {piErrorMessage && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-bold">
                    {piErrorMessage}
                  </div>
                )}

                <InternalProformaInvoiceGenerator
                  key={`${selectedOrderForPi.id}-${piInitialSnapshot?.revisionSourceId || 'new'}`}
                  accountingCalculations
                  referenceId={selectedOrderForPi.masterOrderId || selectedOrderForPi.id}
                  initialSnapshot={piInitialSnapshot}
                  party={selectedOrderForPi.customerShopName || selectedOrderForPi.shopName || selectedOrderForPi.customerName || ''}
                  mobile={selectedOrderForPi.customerMobile}
                  customerState={String((selectedOrderForPi as any).customerState || (selectedOrderForPi as any).state || (selectedOrderForPi as any).customerAddress || '')}
                  customerCity={String(selectedOrderForPi.customerCity || selectedOrderForPi.city || '')}
                  items={selectedOrderForPi.items || []}
                  onDraftChange={() => { if (piPaymentBreakdown?.generatorSnapshot) { setPiFileUrl(''); setPiFileName(''); setPiPaymentBreakdown(null); } }}
                  onGenerated={(image, filename, breakdown) => { setPiFileUrl(image); setPiFileName(filename); setPiPaymentBreakdown(breakdown || null); }}
                />
                {memberUser?.canUploadExternalPi === true && <>
                <RichWhatsAppPasteBox
                  compact
                  label="Upload Order Proforma Invoice (PDF / Scan / Excel Paste)"
                  required={true}
                  accentColor="orange"
                  fileUrl={piFileUrl}
                  fileName={piFileName}
                  onFileSelect={(url, name) => {
                    setPiFileUrl(url);
                    setPiFileName(name);
                    setPiPaymentBreakdown(null);
                  }}
                  placeholderText="Paste copied Excel table (Ctrl+V), paste screenshot image, drop file, or choose file..."
                />
                {piFileUrl && !piPaymentBreakdown?.generatorSnapshot &&
                  <ManualPiPaymentFields value={piPaymentBreakdown} onChange={setPiPaymentBreakdown} />}
                </>}

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Commercial Payment Terms & Message (Optional)</label>
                  <textarea
                    rows={2}
                    value={accountingMessage}
                    onChange={(e) => setAccountingMessage(e.target.value)}
                    placeholder=""
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Revision Reason / Remarks (Optional)</label>
                  <input
                    type="text"
                    value={piChangeReason}
                    onChange={(e) => setPiChangeReason(e.target.value)}
                    placeholder="e.g. Revised tax rate / Updated freight charges"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setSelectedOrderForPi(null)}
                    className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={piSubmitting || !piFileUrl}
                    className="px-5 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white rounded-xl shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    {piSubmitting ? 'Submitting...' : 'Issue Proforma Invoice'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 3: Formal Tax Billing & Clearance Modal with Production Matrix
          ======================================================== */}
      {selectedOrderForBilling && (() => {
        const activeBillingItems = (selectedOrderForBilling.items || []).filter(
          (i: any) => !i.isRejected && i.status !== 'rejected' && !i.rejected
        );
        const isSkd = selectedOrderForBilling.orderSource === 'DIRECT_SKD' || selectedOrderForBilling.factoryDivision === 'RAW_MATERIAL';
        const deliverableQty = calculateOrderDeliverableQty(selectedOrderForBilling);
        const approvedPayment = getApprovedPiPaymentBreakdown(selectedOrderForBilling);
        const paymentMode = String(approvedPayment?.paymentMode || '').toLowerCase();
        const paymentModeLabel = paymentMode === 'split'
          ? `Cash / Bank Split · Bank ${Number(approvedPayment?.bankPercent ?? 50)}% / Cash ${100 - Number(approvedPayment?.bankPercent ?? 50)}%`
          : paymentMode ? paymentMode.charAt(0).toUpperCase() + paymentMode.slice(1) : 'Not recorded on approved PI';
        const billingMoney = (value: unknown) => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        const billingItems = selectedOrderForBilling.items && selectedOrderForBilling.items.length > 0 
          ? selectedOrderForBilling.items 
          : [{
              modelNumber: selectedOrderForBilling.modelNumber || 'Assembly',
              productName: selectedOrderForBilling.customerProductTitle || `${selectedOrderForBilling.orderType || 'SKD'} Assembly Units`,
              itemType: selectedOrderForBilling.orderType || 'SKD',
              quantity: deliverableQty,
              producedQuantity: deliverableQty,
              unit: 'pcs'
            }];

        // Helper function to calculate item-wise quantities consistently!
        const getItemQuantities = (it: any) => {
          const { ordQty, readyQty, issuedQty: prodQty, deliverableQty: totalBillQty, isRej } = calculateItemQuantities(it, isSkd);
          return { readyQty, prodQty, totalBillQty, ordQty, isRej };
        };

        return (
          <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
            <div data-theme-surface-level="2" className="bg-white w-full max-w-6xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
              <div data-theme-navigation className="bg-slate-950 text-white p-3.5 sm:p-5 flex items-start justify-between gap-2 border-b border-slate-800 shrink-0">
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <div className="w-9 h-9 rounded-xl bg-blue-500/20 border border-blue-500/40 flex items-center justify-center text-blue-400 shrink-0 mt-0.5">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h3 data-theme-foreground="navigation" className="font-bold text-sm sm:text-base text-white truncate">Billing &amp; Invoice</h3>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          const oid = selectedOrderForBilling.masterOrderId || selectedOrderForBilling.id;
                          navigator.clipboard.writeText(String(oid));
                          setBillingSuccessMessage(`Order ID #${oid} copied to clipboard for Tally reference!`);
                          setTimeout(() => setBillingSuccessMessage(''), 3000);
                        }}
                        data-theme-order-id-badge="true"
                        className="text-[11px] font-mono font-bold cursor-pointer px-2 py-0.5 rounded transition-colors shrink-0"
                        title="Tap to copy Order ID for Tally reference"
                      >
                        Order #{selectedOrderForBilling.masterOrderId || selectedOrderForBilling.id}
                      </button>
                      <span className="text-[11px] font-mono truncate">
                        {selectedOrderForBilling.customerShopName || selectedOrderForBilling.customerName} ({selectedOrderForBilling.customerCity || selectedOrderForBilling.city || 'Surat'})
                      </span>
                    </div>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setSelectedOrderForBilling(null)} 
                  data-theme-button="close"
                  aria-label="Close Billing & Invoice modal"
                  className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleExecuteBilling} className="flex-1 flex flex-col min-h-0 overflow-hidden">
                <div className="p-3.5 pb-14 sm:p-5 sm:pb-6 space-y-3.5 overflow-y-auto flex-1 touch-auto overscroll-y-auto">
                {billingSuccessMessage && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{billingSuccessMessage}</span>
                  </div>
                )}
                {billingErrorMessage && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-bold flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{billingErrorMessage}</span>
                  </div>
                )}

                {billingMismatchPrompt && (
                  <div role="alertdialog" aria-live="assertive" className="rounded-xl border-2 border-rose-500 bg-rose-50 p-3 text-slate-950 shadow-sm">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-rose-900">PI Amount and Billing Amount do not match.</p>
                        <p className="mt-1 text-xs font-bold">Approved PI billing value: {billingMoney(billingMismatchPrompt.expectedPiAmount)} · Entered bill: {billingMoney(billingMismatchPrompt.finalInvoiceAmount)} · Difference: {billingMoney(Math.abs(billingMismatchPrompt.difference))}</p>
                        {billingMismatchPrompt.paymentComparison && <p className="mt-1 font-bold">
                          Cash expected / billed: ₹{billingMismatchPrompt.paymentComparison.cash.expected} / ₹{billingMismatchPrompt.paymentComparison.cash.actual} · Bank expected / billed: ₹{billingMismatchPrompt.paymentComparison.bank.expected} / ₹{billingMismatchPrompt.paymentComparison.bank.actual}
                        </p>}
                        {billingPaymentInput.cashAmount !== '' && billingPaymentInput.bankAmount !== '' && (() => {
                          const split = compareBillingSplitToInvoice(invoiceAmount, billingPaymentInput);
                          return split.valid && Math.abs(Number(split.differencePaise)) <= 100 && Number(split.differencePaise) !== 0
                            ? <p className="mt-1 rounded-lg border border-amber-300 bg-amber-100 px-2 py-1.5 text-xs font-bold text-amber-950">Split rounding diff: ₹{Math.abs(Number(split.differencePaise) / 100).toFixed(2)} (Cash ₹{(Number(split.cashPaise) / 100).toFixed(2)} + Bank ₹{(Number(split.bankPaise) / 100).toFixed(2)} = ₹{(Number(split.splitPaise) / 100).toFixed(2)})</p>
                            : null;
                        })()}
                        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-extrabold">
                          <input type="checkbox" checked={forceBillingSave} onChange={event => setForceBillingSave(event.target.checked)} className="h-4 w-4 accent-rose-700" />
                          Force to Save this billing with the mismatch
                        </label>
                        <div className="mt-3 flex flex-wrap justify-end gap-2">
                          <button type="button" onClick={() => { setBillingMismatchPrompt(null); setForceBillingSave(false); }} className="rounded-lg border border-slate-400 bg-white px-3 py-1.5 text-xs font-bold text-slate-800">Cancel</button>
                          <button type="button" disabled={!forceBillingSave || billingSubmitting} onClick={() => void executeBilling(true)} className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-50">Force Save</button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Order Production Status Summary */}
                <div className="p-2.5 bg-blue-50/70 border border-blue-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-bold text-blue-950 flex items-center gap-1.5">
                      <span>Source Division:</span>
                      <span className="font-semibold text-slate-800">
                        {selectedOrderForBilling.factoryDivision === 'RAW_MATERIAL' || selectedOrderForBilling.orderType === 'SKD' ? 'SKD Packing Floor' : 'Production Line (QC Passed)'}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Customer: <strong className="text-blue-900">{selectedOrderForBilling.customerShopName || selectedOrderForBilling.customerName}</strong>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Deliverable Finished Qty</span>
                    <span className="text-sm font-mono font-black text-blue-900 bg-white px-2.5 py-0.5 rounded-lg border border-blue-200">
                      {deliverableQty} units
                    </span>
                  </div>
                </div>

                {selectedOrderForBilling.assemblyNotes && (
                  <div className="rounded-xl border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
                    <strong className="inline text-[10px] uppercase tracking-wide">{getInstructionAuthor(selectedOrderForBilling, selectedOrderForBilling.assemblyNotes, 'PRODUCTION_TO_QC') || 'Legacy record'} (Production): </strong>
                    <span className="whitespace-pre-wrap break-words">{selectedOrderForBilling.assemblyNotes}</span>
                  </div>
                )}

                <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
                  <button
                    type="button"
                    onClick={() => setShowAllBillingInstructions(value => !value)}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm font-bold text-slate-800"
                    aria-expanded={showAllBillingInstructions}
                  >
                    <span>Show All Instructions</span>
                    <span className="rounded-full bg-white px-2 py-0.5 text-xs">{getOrderInstructionHistory(selectedOrderForBilling).length}</span>
                  </button>
                  {showAllBillingInstructions && (
                    <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
                      {getOrderInstructionHistory(selectedOrderForBilling).length === 0 ? (
                        <p className="text-xs text-slate-500">No instructions recorded for this order.</p>
                      ) : getOrderInstructionHistory(selectedOrderForBilling).map(entry => (
                        <article key={entry.id} className="rounded-lg border border-slate-200 bg-white p-2.5">
                          <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                            <strong className="text-xs text-slate-800">{formatInstructionByline(entry)}</strong>
                            <time className="text-[10px] text-slate-500">{entry.createdAt ? new Date(entry.createdAt).toLocaleString() : 'Time not recorded'}</time>
                          </div>
                          <p className="mt-1 whitespace-pre-wrap break-words text-xs text-slate-700">{entry.instruction}</p>
                          
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                {/* Production Items Matrix View */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <span>Product Item Matrix</span>
                      <span className="text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                        {billingItems.length} Items
                      </span>
                    </label>
                    <span className="text-[11px] text-slate-500">
                      Ready: <strong className="text-blue-700">{selectedOrderForBilling.readyStockQty || 0}</strong> • Produced: <strong className="text-purple-700">{selectedOrderForBilling.producedQty || selectedOrderForBilling.materialIssuedQty || 0}</strong>
                    </span>
                  </div>

                  {/* Production Items Matrix View with Unified Scroll-Fix */}
                  <OrderItemMatrixTable items={billingItems} isSkdOrder={isSkd} factoryDivision={selectedOrderForBilling.factoryDivision} showQuotedPrice showTitleHeader={false} />

                </div>

                {/* Compact billing fields with a side-by-side PDF drop zone */}
                <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2 sm:items-stretch">
                  <div className="grid content-start gap-2.5">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Add Invoice Number <span className="text-rose-500">* (Mandatory)</span></label>
                      <input type="text" required value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} placeholder="e.g. GST/26-27/0842 (from Tally)" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white" />
                      <span className="mt-1 block text-[10px] text-slate-500">Official Tally GST Tax Invoice Reference</span>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-slate-700">Add Invoice Amount (₹) <span className="text-rose-500">* (Mandatory)</span></label>
                      <input type="number" required min="1" value={invoiceAmount} onChange={(e) => { setInvoiceAmount(e.target.value); setBillingMismatchPrompt(null); setForceBillingSave(false); setBillingErrorMessage(''); }} placeholder="Enter billed amount (₹)" className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white" />
                    </div>
                    {getPiBillingPaymentExpectation(approvedPayment) && (
                      <div className="grid grid-cols-2 gap-2">
                        {(['cashAmount', 'bankAmount'] as const).map(field => <label key={field} className="text-xs font-bold">
                          {field === 'cashAmount' ? 'Billed Cash (₹)' : 'Billed Bank (₹)'}
                          <input type="number" min="0" step="0.01" required value={billingPaymentInput[field]}
                            onChange={event => { setBillingPaymentInput(previous => ({ ...previous, [field]: event.target.value })); setBillingMismatchPrompt(null); setForceBillingSave(false); setBillingErrorMessage(''); }}
                            className="mt-1 w-full rounded-xl border px-2 py-1.5" />
                        </label>)}
                      </div>
                    )}
                    {getPiBillingPaymentExpectation(approvedPayment) && (
                      <BillingSplitReconciliationStrip invoiceAmount={invoiceAmount} payments={billingPaymentInput}
                        onRound={(next) => { setBillingPaymentInput(next); setBillingMismatchPrompt(null); setForceBillingSave(false); setBillingErrorMessage(''); }} />
                    )}
                  </div>
                  <div className="flex min-h-[112px] flex-col">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-slate-700">Attach Tax Invoice PDF <span className="font-normal text-slate-400">(Optional)</span></label>
                      <span className="shrink-0 rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700">PDF only</span>
                    </div>
                    {invoicePdfUrl ? (
                      <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                          <div className="min-w-0 truncate">
                            <p className="truncate text-xs font-bold text-slate-900">{invoiceFileName || 'Tax_Invoice.pdf'}</p>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] font-bold text-emerald-700">✓ PDF Ready</span>
                              <button type="button" onClick={() => openDocumentViewer({ url: invoicePdfUrl, title: 'Tax Invoice - #' + (invoiceNumber || 'Final'), subtitle: invoiceFileName || 'Tax_Invoice.pdf', fileName: invoiceFileName || 'Tax_Invoice.pdf', customerName: selectedOrderForBilling?.customerShopName || selectedOrderForBilling?.customerName, documentType: 'INVOICE' })} className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer"><Eye className="h-3 w-3" /><span>Preview</span></button>
                            </div>
                          </div>
                        </div>
                        <button type="button" onClick={() => { setInvoicePdfUrl(''); setInvoiceFileName(''); }} className="shrink-0 rounded-lg border border-rose-200 bg-white px-2 py-1 text-[10px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer">Replace</button>
                      </div>
                    ) : (
                      <label onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }} onDrop={(e) => { e.preventDefault(); const file = e.dataTransfer.files?.[0]; if (file) uploadInvoicePdf(file); }} className="group flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/40">
                        <Upload className="mb-1 h-5 w-5 text-blue-600 transition-colors group-hover:text-blue-700" />
                        <span className="text-xs font-bold text-slate-800 group-hover:text-blue-700">Choose PDF / Drop here</span>
                        <span className="text-[10px] text-slate-500">Browse or drag and drop a tax invoice</span>
                        <input type="file" accept="application/pdf,.pdf" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) uploadInvoicePdf(file); e.currentTarget.value = ''; }} />
                      </label>
                    )}
                  </div>
                </div>
                {/* Attached Proforma Invoices (Approved Enquiry & Order PI) for Billing Verification */}
                {(() => {
                  const ordAny: any = selectedOrderForBilling;

                  // Inquiry PI approval is retained in the source revision history on conversion.
                  const approvedInquiryRevision = (Array.isArray(ordAny.sourceInquiryPiHistory) ? ordAny.sourceInquiryPiHistory : [])
                    .filter((revision: any) => ['VERIFIED', 'ACCEPTED'].includes(String(revision?.status || '').toUpperCase()))
                    .sort((a: any, b: any) => Date.parse(b?.verifiedAt || b?.issuedAt || '') - Date.parse(a?.verifiedAt || a?.issuedAt || ''))[0];
                  const approvedInquiryPiUrl = approvedInquiryRevision?.fileUrl || ordAny.inquiryPiFileUrl;
                  const hasApprovedInquiryPi = Boolean(approvedInquiryPiUrl) && Boolean(approvedInquiryRevision ||
                    ordAny.inquiryPiStatus === 'APPROVED' || ordAny.inquiryPiStatus === 'VERIFIED' || ordAny.inquiryPiStatus === 'ACCEPTED' ||
                    ordAny.inquiryPiApprovedBySales === true || ordAny.inquiryPiApproved === true);

                  // 2. Approved Order PI (final approved version only, excluding rejected or pending revisions)
                  const approvedRevision = getApprovedPi(ordAny);
                  const approvedOrderPi = approvedRevision?.piFileUrl ? {
                    url: approvedRevision.piFileUrl,
                    fileName: `Approved_Order_PI_Rev_${approvedRevision.revisionNumber}.pdf`,
                    label: `Approved Order PI (Rev #${approvedRevision.revisionNumber})`
                  } : null;

                  if (!hasApprovedInquiryPi && !approvedOrderPi) return null;

                  return (
                    <div className="p-3.5 bg-amber-50/80 border border-amber-300 rounded-2xl space-y-2">
                      <div className="flex items-center gap-2 text-amber-900 font-extrabold text-xs">
                        <FileText className="w-4 h-4 text-amber-600" />
                        <span>Sales Representative Approved Proforma Invoices (PI):</span>
                      </div>
                      <div className="space-y-1.5">
                        {hasApprovedInquiryPi && (
                          <div className="flex items-center justify-between p-2 bg-white border border-amber-200 rounded-xl text-xs shadow-2xs">
                            <div className="flex items-center gap-2 truncate">
                              <span className="px-2 py-0.5 bg-amber-100 text-amber-900 rounded font-bold text-[10px] border border-amber-300">Approved Inquiry PI</span>
                              <span className="font-semibold text-slate-800 truncate">{approvedInquiryRevision?.fileName || ordAny.inquiryPiFileName || 'Enquiry_Estimate_PI_Approved.pdf'}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: approvedInquiryPiUrl,
                                title: `Approved Inquiry Estimate PI - Order #${ordAny.orderNumber || ordAny.id}`,
                                subtitle: approvedInquiryRevision?.fileName || ordAny.inquiryPiFileName || 'Enquiry_Estimate_PI',
                                customerName: ordAny.customerShopName || ordAny.customerName,
                                shareMessage: formatPiSplitShareMessage(getApprovedPiPaymentBreakdown(ordAny) || ordAny.inquiryPiPaymentBreakdown, getPiShareMessageContext(ordAny)),
                                documentType: 'PI'
                              })}
                              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-[11px] flex items-center gap-1 shrink-0 shadow-2xs transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>View Approved Inquiry PI</span>
                            </button>
                          </div>
                        )}

                        {approvedOrderPi && (
                          <div className="space-y-1.5 rounded-xl border-2 border-blue-300 bg-blue-50 p-2.5 text-slate-950">
                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-2 text-xs shadow-2xs">
                            <div className="flex items-center gap-2 truncate">
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-900 rounded font-bold text-[10px] border border-emerald-300">{approvedOrderPi.label}</span>
                              <span className="font-semibold text-slate-800 truncate">{approvedOrderPi.fileName}</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {approvedPayment && <strong className="text-[17px] font-black text-blue-950">Payment Mode: {paymentModeLabel}</strong>}
                              <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: approvedOrderPi!.url,
                                title: `Approved Order Proforma Invoice - Order #${ordAny.orderNumber || ordAny.id}`,
                                subtitle: approvedOrderPi!.fileName,
                                customerName: ordAny.customerShopName || ordAny.customerName,
                                shareMessage: formatPiSplitShareMessage(approvedPayment, getPiShareMessageContext(ordAny)),
                                documentType: 'PI'
                              })}
                              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg text-[11px] flex items-center gap-1 shrink-0 shadow-2xs transition-colors cursor-pointer"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>View Approved Order PI</span>
                              </button>
                            </div>
                          </div>
                          {approvedPayment && (
                            <div className="grid grid-cols-3 gap-2 rounded-xl border border-blue-200 bg-blue-50 px-2 py-1.5 text-xs font-black text-slate-950">
                              <div><span className="block text-[10px] font-bold uppercase text-slate-600">Cash Amount</span>{billingMoney(approvedPayment.cashAmount)}</div>
                              <div><span className="block text-[10px] font-bold uppercase text-slate-600">Bank Amount</span>{billingMoney(approvedPayment.bankAmount)}</div>
                              <div><span className="block text-[10px] font-bold uppercase text-slate-600">Total Amount</span>{billingMoney(approvedPayment.totalAmount)}</div>
                            </div>
                          )}
                        </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-800">
                    <input
                      type="checkbox"
                      checked={isSplitDelivery}
                      onChange={(e) => { setIsSplitDelivery(e.target.checked); setBillingMismatchPrompt(null); setForceBillingSave(false); }}
                      className="w-4 h-4 text-blue-600 rounded-sm"
                    />
                    <span>Split Delivery Billing (Partial Shipment Clearance)</span>
                  </label>
                  {isSplitDelivery && (
                    <div className="mt-2 pt-2
 border-t border-slate-200">
                      <label className="block text-xs text-slate-600 mb-1">Dispatched Quantity for this Invoice Part:</label>
                      <input
                        type="number"
                        min="1"
                        value={splitQuantity}
                        onChange={(e) => setSplitQuantity(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl font-bold font-mono"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 p-3 sm:px-5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedOrderForBilling(null)}
                    data-theme-button="secondary"
                    className="px-4 py-2.5 text-xs font-bold text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={billingSubmitting}
                    data-theme-button="primary"
                    className="px-6 py-2.5 text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>{billingSubmitting ? 'Recording...' : 'Billing Done'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ========================================================
          MODAL 3.5: Stock Journal (JV) Verification & Item Matrix Modal
          ======================================================== */}
      {selectedOrderForJvPosting && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-6xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="bg-slate-950 text-white p-3.5 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-400 shrink-0">
                  <Boxes className="w-5 h-5" />
                </div>
                <div>
                   <h3 data-theme-foreground="navigation" className="font-bold text-sm sm:text-base text-white">Stock Journal Verification</h3>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-1.5 mt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        const orderIdStr = String(selectedOrderForJvPosting.masterOrderId || selectedOrderForJvPosting.id);
                        navigator.clipboard.writeText(orderIdStr);
                        setCopiedJvOrderId(true);
                        setTimeout(() => setCopiedJvOrderId(false), 1500);
                      }}
                      className="text-base sm:text-lg font-black text-cyan-400 font-mono hover:text-cyan-300 hover:underline cursor-pointer bg-cyan-500/10 px-2.5 py-0.5 rounded-lg border border-cyan-500/30 flex items-center gap-1.5 transition-colors"
                      title="Tap to copy Order ID"
                    >
                      <span>Order #{selectedOrderForJvPosting.masterOrderId || selectedOrderForJvPosting.id}</span>
                      {copiedJvOrderId && <Check className="w-4 h-4 text-emerald-400 inline" />}
                    </button>
                    <span className="text-xs text-slate-300 font-semibold">
                      <span className="hidden sm:inline">• </span>
                      {selectedOrderForJvPosting.customerShopName || selectedOrderForJvPosting.customerName}
                    </span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => setSelectedOrderForJvPosting(null)}
                data-theme-button="close"
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteStockJv} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto flex-1 touch-auto overscroll-y-auto">
              {/* Order Overview Banner */}
              <div className="p-2.5 bg-cyan-50/70 border border-cyan-200/80 rounded-2xl flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-cyan-950 flex items-center gap-1.5">
                    <span>Customer:</span>
                    <span className="font-normal text-slate-800">{selectedOrderForJvPosting.customerShopName || selectedOrderForJvPosting.customerName} ({selectedOrderForJvPosting.customerCity || selectedOrderForJvPosting.city || 'Surat'})</span>
                  </div>
                  <div className="text-slate-600">
                    Store Keeper: <strong className="text-cyan-900">{getRecordedStorekeeperName(selectedOrderForJvPosting as any)}</strong> • Status: <strong className="text-cyan-900">{selectedOrderForJvPosting.materialStatus || 'FULL_ISSUED'}</strong>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Total Issued Quantity</span>
                  <span className="text-sm font-mono font-black text-cyan-900 bg-white px-2.5 py-0.5 rounded-lg border border-cyan-200">
                    {jvVerifiedItems.reduce((sum, item) => sum + (Number(item.actualIssuedQty) || 0), 0)} units
                  </span>
                </div>
              </div>

              {jvSuccessMessage && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{jvSuccessMessage}</span>
                </div>
              )}
              {jvErrorMessage && (
                <div className="p-2.5 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl font-bold flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{jvErrorMessage}</span>
                </div>
              )}

              {/* Item Matrix Table */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <span>Item-Wise Production Matrix & Material Checklist</span>
                    <span className="text-[10px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">
                      {jvVerifiedItems.filter(i => i.checked).length} of {jvVerifiedItems.length} checked
                    </span>
                  </label>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleToggleAllJvItems(true)}
                      className="text-[11px] font-bold text-cyan-700 hover:text-cyan-900 cursor-pointer underline"
                    >
                      Check All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllJvItems(false)}
                      className="text-[11px] font-bold text-slate-500 hover:text-slate-700 cursor-pointer underline"
                    >
                      Uncheck All
                    </button>
                  </div>
                </div>

                <OrderItemMatrixTable
                  
                  items={jvVerifiedItems.map(item => ({ ...(item.rawItem || item), readyStockQty: item.readyStockQty, isRejected: item.isRejected }))}
                  factoryDivision={selectedOrderForJvPosting.factoryDivision}
                  showQuotedPrice showTitleHeader={false}
                  selection={{ checked: jvVerifiedItems.map(item => item.checked), onToggle: handleToggleJvItem, onToggleAll: handleToggleAllJvItems }}
                  quantityResolver={(_, index) => {
                    const item = jvVerifiedItems[index];
                    return calculateItemQuantities({
                      ...item.rawItem,
                      quantity: item.orderedQuantity,
                      readyStockQty: item.readyStockQty,
                      issuedQuantity: item.actualIssuedQty,
                      isRejected: item.isRejected
                    }, selectedOrderForJvPosting.orderSource === 'DIRECT_SKD' || selectedOrderForJvPosting.factoryDivision === 'RAW_MATERIAL' || selectedOrderForJvPosting.orderType === 'SKD');
                  }}
                />
              </div>

              {selectedOrderForJvPosting.toManufactureQty === 0 &&
                Number(selectedOrderForJvPosting.readyStockQty) > 0 &&
                jvVerifiedItems.reduce((sum, item) => sum + (Number(item.actualIssuedQty) || 0), 0) === 0 && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-2">
                  <div className="text-xs font-bold text-amber-900">No material was issued for this order.</div>
                  <p className="text-[11px] text-amber-800">If this pending entry was created by mistake for 100% ready stock, record a reason to close it. Existing journal history is retained.</p>
                  <textarea
                    value={jvTerminationReason}
                    onChange={e => setJvTerminationReason(e.target.value)}
                    rows={2}
                    maxLength={500}
                    placeholder="Reason for marking this entry not required"
                    className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={handleTerminateReadyStockJv}
                    disabled={jvSubmitting || jvTerminationReason.trim().length < 5}
                    className="px-3 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white rounded-lg disabled:opacity-50"
                  >
                    {jvSubmitting ? 'Saving...' : 'Mark as not required'}
                  </button>
                </div>
              )}

              {/* Form controls: JV Number & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Stock JV Voucher Number *</label>
                  <input
                    type="text"
                    required
                    value={jvNumberInput}
                    onChange={(e) => setJvNumberInput(e.target.value)}
                    placeholder="e.g. JV-948210"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 font-mono font-bold focus:bg-white focus:border-cyan-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 block mt-1">Unique Stock Journal Voucher identifier</span>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Journal Remarks / Notes</label>
                  <input
                    type="text"
                    value={jvNotesInput}
                    onChange={(e) => setJvNotesInput(e.target.value)}
                    placeholder="Stock consumption remarks..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl text-slate-900 focus:bg-white focus:border-cyan-500 outline-none"
                  />
                  <span className="text-[10px] text-slate-500 block mt-1">Audit ledger notation</span>
                </div>
              </div>

              {/* Verification Summary Banner */}
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200/80 flex items-center justify-between text-xs flex-wrap gap-2">
                <div>
                  <span className="text-slate-600">Checked Items: </span>
                  <strong className="text-slate-900">
                    {jvVerifiedItems.filter(i => i.checked && !i.isRejected).length} of {jvVerifiedItems.filter(i => !i.isRejected).length}
                  </strong>
                  {jvVerifiedItems.some(i => i.isRejected) && (
                    <span className="text-rose-600 font-semibold ml-2">
                      ({jvVerifiedItems.filter(i => i.isRejected).length} rejected excluded)
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-slate-600">Total Verified Issued Units: </span>
                  <strong className="text-cyan-900 font-mono font-black text-sm">
                    {jvVerifiedItems.filter(i => i.checked && !i.isRejected).reduce((acc, it) => acc + (Number(it.actualIssuedQty) || 0), 0)} units
                  </strong>
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div className="shrink-0 p-3 sm:px-5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedOrderForJvPosting(null)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={jvSubmitting}
                  className="px-6 py-2.5 text-xs font-bold bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{jvSubmitting ? 'Posting JV...' : 'JV Done / Post Stock Journal'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 4: PI Revision History Chain Drawer
          ======================================================== */}
      {viewingRevisionOrder && (
        <div data-theme-pi-revision-history="true" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Proforma Invoice Revision History</h3>
                  <p className="text-[10px] text-indigo-400 font-mono">Order #{viewingRevisionOrder.masterOrderId || viewingRevisionOrder.id}</p>
                </div>
              </div>
              <button onClick={() => setViewingRevisionOrder(null)} data-theme-button="close" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 overflow-y-auto flex-1 touch-auto">
              {(viewingRevisionOrder.piRevisions || []).map((rev, idx) => (
                <div key={idx} data-theme-surface-level="3" className="p-4 accounting-card-neutral rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span data-theme-pi-revision-badge="true" className="text-xs font-bold px-2.5 py-0.5 rounded-full border">
                      Revision #{rev.revisionNumber} {idx === (viewingRevisionOrder.piRevisions?.length || 1) - 1 ? '(Current Active)' : '(Superseded)'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{rev.createdAt?.slice(0, 10)}</span>
                  </div>

                  <p data-theme-pi-revision-copy="true" className="text-xs"><strong>Terms:</strong> {rev.accountingMessage || ''}</p>
                  {rev.snapshot && (
                    <button type="button" onClick={() => {
                      setPiInitialSnapshot({ ...rev.snapshot, revisionSourceId: rev.id });
                      setSelectedOrderForPi(viewingRevisionOrder);
                      setPiChangeReason(`Revision based on #${rev.revisionNumber}`);
                      setPiPaymentBreakdown(null);
                      setPiFileUrl('');
                      setPiFileName('');
                      setViewingRevisionOrder(null);
                    }} data-theme-pi-revision-link="true" className="text-xs font-bold underline">
                      Edit as new revision
                    </button>
                  )}
                  {rev.changeReason && (
                    <p className="text-xs text-slate-500"><strong>Revision Reason:</strong> {rev.changeReason}</p>
                  )}
                  <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                    <span>Issued By: {rev.createdBy}</span>
                    {rev.piFileUrl && (
                      <button
                        type="button"
                        onClick={() => openDocumentViewer({
                          url: rev.piFileUrl,
                          title: `Proforma Invoice Revision #${rev.revisionNumber}`,
                          subtitle: [rev.changeReason, `Order #${viewingRevisionOrder.masterOrderId || viewingRevisionOrder.id}`, `Issued by ${rev.createdBy}`].filter(Boolean).join(' · '),
                          customerName: viewingRevisionOrder.customerShopName || viewingRevisionOrder.customerName,
                          shareMessage: formatPiSplitShareMessage(rev.paymentBreakdown, getPiShareMessageContext(viewingRevisionOrder)),
                          documentType: 'PI'
                        })}
                        data-theme-pi-revision-link="true" className="font-bold flex items-center gap-1 cursor-pointer transition-colors text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View PI Document</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const ord = viewingRevisionOrder;
                    setViewingRevisionOrder(null);
                    setSelectedOrderForPi(ord);
                    setPiPaymentBreakdown(null);
                    setPiFileUrl('');
                    setPiFileName('');
                    setAccountingMessage(ord.piInstructions || '');
                    setPiChangeReason('');
                  }}
                  data-theme-button="primary"
                  className="px-4 py-2 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl cursor-pointer flex items-center gap-1.5 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Upload New Revision</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingRevisionOrder(null)}
                  data-theme-button="secondary"
                  className="px-5 py-2 text-xs font-bold bg-slate-900 text-white rounded-xl cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 5: Stock JV Printable / Viewable Voucher
          ======================================================== */}
      {selectedJvForVoucher && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Printer className="w-5 h-5 text-purple-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Stock Journal (JV) Consumption Voucher</h3>
                  <p className="text-[10px] text-purple-400 font-mono">Voucher #{selectedJvForVoucher.jvNumber}</p>
                </div>
              </div>
              <button onClick={() => setSelectedJvForVoucher(null)} data-theme-button="close" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1 touch-auto">
              <div className="p-3 bg-purple-50 rounded-2xl border border-purple-200/80 text-xs space-y-1">
                <div className="flex justify-between font-bold text-purple-950">
                  <span>Order Reference:</span>
                  <span>#{selectedJvForVoucher.masterOrderId}</span>
                </div>
                <div className="flex justify-between text-purple-900">
                  <span>Customer Shop:</span>
                  <span>{selectedJvForVoucher.customerShopName} ({selectedJvForVoucher.customerCity || 'Surat'})</span>
                </div>
                <div className="flex justify-between text-purple-900">
                  <span>Posting Date:</span>
                  <span>{selectedJvForVoucher.formattedDate || selectedJvForVoucher.date}</span>
                </div>
                <div className="flex justify-between text-purple-900">
                  <span>Posted By:</span>
                  <span className="font-semibold">{selectedJvForVoucher.postedBy || 'Accounting Manager'}</span>
                </div>
                {selectedJvForVoucher.notes && (
                  <div className="pt-1 border-t border-purple-200/60 text-purple-950 font-medium">
                    <span>Notes: {selectedJvForVoucher.notes}</span>
                  </div>
                )}
                {selectedJvForVoucher.productionRequisitionNotes && (
                  <div className="pt-1 border-t border-purple-200/60 text-purple-950 font-medium">
                    <strong className="block text-[10px] uppercase font-bold tracking-wide">{resolveStockJvInstructionAuthor(selectedJvForVoucher, 'PRODUCTION_STOCK_CHECK')} (Stock):</strong>
                    <span className="whitespace-pre-wrap break-words">{selectedJvForVoucher.productionRequisitionNotes}</span>
                  </div>
                )}
              </div>

              <div>
                <span className="text-xs font-bold text-slate-900 block mb-1">Deducted Raw Materials & Verified Components:</span>
                <div className="border border-slate-200 rounded-2xl overflow-hidden text-xs">
                  <div className="bg-slate-100 p-2.5 font-bold text-slate-700 flex justify-between items-center">
                    <span>Item / Spec</span>
                    <span>Actual Issued Qty</span>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(selectedJvForVoucher.items || []).map((it, idx) => {
                      const currentOrder = orders.find(order => order.id === selectedJvForVoucher.orderId || (order.masterOrderId || order.id) === selectedJvForVoucher.masterOrderId);
                      const currentItem = it.id ? currentOrder?.items?.find(item => item.id === it.id) : undefined;
                      const isRej = Boolean((it as any).isRejected || (it as any).status === 'rejected' || (it as any).rejected);
                      return (
                        <div key={idx} className={`p-2.5 flex justify-between items-center gap-2 ${isRej ? 'bg-rose-50/50 line-through text-slate-400 decoration-rose-500' : ''}`}>
                          <div className="flex items-center gap-2 min-w-0">
                            {isRej ? (
                              <span className="w-4 h-4 rounded-full bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 font-black text-[9px]" title="Rejected">
                                ✕
                              </span>
                            ) : it.checked !== false ? (
                              <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0" title="Verified">
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            ) : (
                              <span className="w-4 h-4 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                                -
                              </span>
                            )}
                            <div className="truncate">
                              <span className={`font-medium block truncate ${isRej ? 'line-through text-slate-400' : 'text-slate-800'}`}>
                                {formatOrderItemLine(currentItem || it, { includeSupplyType: false })}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isRej ? (
                              <>
                                <span className="font-mono font-bold text-slate-400 line-through bg-slate-100 px-2 py-0.5 rounded-md">
                                  0 {it.unit || 'units'}
                                </span>
                                <span className="no-underline px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-700 border border-rose-200 uppercase">
                                  REJECTED
                                </span>
                              </>
                            ) : (
                              <span className="font-mono font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded-md">
                                {it.issuedQuantity ?? it.quantity} {it.unit || 'units'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs flex justify-between items-center font-bold">
                <span>Total Materials Issued & Accounted:</span>
                <span className="text-sm font-mono text-purple-950 font-black">{selectedJvForVoucher.totalQuantity} units</span>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedJvForVoucher(null)}
                  data-theme-button="secondary"
                  className="px-5 py-2 text-xs font-bold bg-slate-900 text-white rounded-xl cursor-pointer"
                >
                  Close Voucher
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 6: General Order Details Inspector
          ======================================================== */}
      {inspectingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-2xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-start justify-between gap-2 border-b border-slate-800 shrink-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <FileText className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 data-theme-foreground="navigation" className="font-bold text-sm text-white truncate">Full Order Details</h3>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span data-vista-order-id="true" className="text-[11px] text-amber-400 font-mono font-bold shrink-0">#{inspectingOrder.masterOrderId || inspectingOrder.id}</span>
                    <span className="text-[11px] font-mono truncate">• {inspectingOrder.customerShopName || inspectingOrder.customerName} ({inspectingOrder.city || 'Surat'})</span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    window.location.hash = `order-detail/${inspectingOrder.id}`;
                  }}
                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] rounded-lg transition-all hidden sm:flex items-center gap-1 cursor-pointer"
                  title="Open full timeline history page"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>Timeline Page</span>
                </button>
                <button type="button" onClick={() => setInspectingOrder(null)} data-theme-button="close" aria-label="Close Order Details" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-3.5 pb-10 sm:p-5 sm:pb-6 space-y-4 overflow-y-auto overflow-x-auto min-h-0 flex-1 text-xs">
  
            <div className="grid grid-cols-2 gap-2 sm:gap-3 text-xs">
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Customer</span>
                  <span className="font-bold text-slate-900 block truncate">{inspectingOrder.customerShopName || inspectingOrder.customerName}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">{inspectingOrder.city || 'Surat'}</span>
                </div>
                <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 block uppercase">Billing Status</span>
                  <span className="font-bold text-slate-900 block">{inspectingOrder.billingStatus || 'Pending'}</span>
                  <span className="text-slate-500 block text-[11px] mt-0.5">Inv: {inspectingOrder.invoiceNumber || 'None'}</span>
                </div>
              </div>

              <div>
                {(() => {
                  const isSkdModal = inspectingOrder.orderSource === 'DIRECT_SKD' || inspectingOrder.factoryDivision === 'RAW_MATERIAL' || inspectingOrder.orderType === 'SKD';
                  return (
                    <OrderItemMatrixTable
                      items={inspectingOrder.items || []}
                      isSkdOrder={isSkdModal}
                      title="Products Ordered & Detailed Quantity Matrix"
                      showQuotedPrice
                    />
                  );
                })()}
              </div>

              {(() => {
                const cleanInst = getCleanOrderInstructions(inspectingOrder);
                if (!cleanInst) return null;
                return (
                  <div className="p-3 bg-amber-50/90 border border-amber-200/90 rounded-2xl">
                    <span className="text-[10px] uppercase font-bold text-amber-900 block mb-1">
                      Order Remarks & Instructions
                    </span>
                    <p className="text-xs text-amber-950 font-medium break-words whitespace-pre-wrap leading-relaxed">
                      {cleanInst}
                    </p>
                  </div>
                );
              })()}

              {/* Attached Photos & Documents (Direct Multi-Photo Gallery Viewer & Grid) */}
              {(() => {
                const insAny: any = inspectingOrder;
                const hasPi = Boolean(insAny.piFileUrl);
                const hasInqPi = Boolean(insAny.inquiryPiFileUrl);
                const hasInv = Boolean(insAny.invoicePdfUrl);
                const hasDocs = hasPi || hasInqPi || hasInv;

                return (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                    {/* Official Documents Pills */}
                    {hasDocs && (
                      <div className="space-y-1.5 pb-2 border-b border-slate-200/80">
                        <span className="text-[10px] uppercase font-bold text-slate-500 block">
                          Official Documents
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {hasInqPi && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: insAny.inquiryPiFileUrl,
                                title: `Enquiry Estimate PI - Order #${insAny.masterOrderId || insAny.id}`,
                                customerName: insAny.customerShopName || insAny.customerName,
                                shareMessage: formatPiSplitShareMessage(insAny.inquiryPiPaymentBreakdown, getPiShareMessageContext(insAny)),
                                documentType: 'PI'
                              })}
                              className="px-2.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-amber-600" />
                              <span>Enquiry PI</span>
                            </button>
                          )}
                          {hasPi && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: insAny.piFileUrl,
                                title: `Order PI - Order #${insAny.masterOrderId || insAny.id}`,
                                customerName: insAny.customerShopName || insAny.customerName,
                                shareMessage: formatPiSplitShareMessage(getApprovedPiPaymentBreakdown(insAny), getPiShareMessageContext(insAny)),
                                documentType: 'PI'
                              })}
                              className="px-2.5 py-1.5 bg-orange-100 hover:bg-orange-200 text-orange-900 border border-orange-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-orange-600" />
                              <span>Order PI</span>
                            </button>
                          )}
                          {hasInv && (
                            <button
                              type="button"
                              onClick={() => openDocumentViewer({
                                url: insAny.invoicePdfUrl,
                                title: `Tax Invoice #${insAny.invoiceNumber || 'Final'} - Order #${insAny.masterOrderId || insAny.id}`,
                                customerName: insAny.customerShopName || insAny.customerName,
                                documentType: 'INVOICE'
                              })}
                              className="px-2.5 py-1.5 bg-purple-100 hover:bg-purple-200 text-purple-900 border border-purple-300 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                            >
                              <FileText className="w-3.5 h-3.5 text-purple-600" />
                              <span>Tax Invoice</span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {/* All Packaging, Parcel, Bilty & Stage Photos in Multi-Photo Grid with Stage Badges */}
                    <OrderStagePhotosGrid 
                      order={inspectingOrder} 
                      showTitle={true}
                    />
                  </div>
                );
              })()}
            </div>

            <div className="bg-slate-50 p-3 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  window.location.hash = `order-detail/${inspectingOrder.id}`;
                }}
                className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open Full Timeline History Page</span>
              </button>
              <button
                type="button"
                onClick={() => setInspectingOrder(null)}
                data-theme-button="secondary"
                className="px-5 py-2 text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL: Edit Submitted Billing Details
          ======================================================== */}
      {editingBillingOrder && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-lg max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div data-theme-navigation className="bg-slate-950 text-white p-3.5 sm:p-4 flex items-start justify-between gap-2 border-b border-slate-800 shrink-0">
              <div className="flex items-start gap-2 min-w-0 flex-1">
                <Receipt className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <h3 data-theme-foreground="navigation" className="font-bold text-sm text-white truncate">Edit Billing Details</h3>
                  <p className="text-[11px] font-mono truncate">Order #{editingBillingOrder.masterOrderId || editingBillingOrder.id} • {editingBillingOrder.customerShopName || editingBillingOrder.customerName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingBillingOrder(null)}
                data-theme-button="close"
                aria-label="Close Edit Billing Details"
                className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditBilling} className="flex flex-col flex-1 min-h-0">
              <div className="p-3.5 pb-14 sm:p-5 sm:pb-6 space-y-4 overflow-y-auto min-h-0 flex-1 overscroll-contain text-xs">
                {/* Order Summary banner */}
                <div className="p-3 bg-blue-50/80 border border-blue-200/80 rounded-2xl text-xs space-y-1">
                  <div className="flex justify-between items-center text-blue-950">
                    <span className="font-bold">Customer Shop:</span>
                    <span className="font-semibold">{editingBillingOrder.customerShopName || editingBillingOrder.customerName} ({editingBillingOrder.city || 'Surat'})</span>
                  </div>
                  <div className="flex justify-between items-center text-blue-950">
                    <span className="font-bold">Total Deliverable Units:</span>
                    <span className="font-mono font-bold text-sm text-blue-900">{calculateOrderDeliverableQty(editingBillingOrder)} pcs</span>
                  </div>
                </div>

                {/* 1. Invoice Number */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Tax Invoice Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={editInvoiceNumber}
                    onChange={(e) => setEditInvoiceNumber(e.target.value)}
                    placeholder="e.g. INV-2026-0891"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-mono font-bold text-slate-900"
                  />
                </div>

                {/* 2. Invoice Amount */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Total Final Invoice Amount (₹) *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-slate-400">₹</span>
                    <input
                      type="number"
                      required
                      min="1"
                      step="any"
                      value={editInvoiceAmount}
                      onChange={(e) => { setEditInvoiceAmount(e.target.value); setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); setEditBillingErrorMessage(''); }}
                      placeholder="e.g. 125000"
                      className="w-full pl-7 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 font-mono font-bold text-slate-900 text-sm"
                    />
                  </div>
                </div>

                {/* 3. Invoice PDF / Document Upload */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Attached Invoice PDF / Document
                  </label>
                  {editInvoicePdfUrl ? (
                    <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText className="w-5 h-5 text-emerald-600 shrink-0" />
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-emerald-950 block truncate">
                            {editInvoiceFileName || 'Tax_Invoice.pdf'}
                          </span>
                          <button
                            type="button"
                            onClick={() => openDocumentViewer({
                              url: editInvoicePdfUrl,
                              title: `Tax Invoice #${editInvoiceNumber || 'INV'}`,
                              customerName: editingBillingOrder.customerShopName || editingBillingOrder.customerName,
                              documentType: 'INVOICE'
                            })}
                            className="text-[10px] text-emerald-700 font-semibold hover:underline cursor-pointer flex items-center gap-1"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Preview Attached Invoice</span>
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditInvoicePdfUrl('');
                          setEditInvoiceFileName('');
                        }}
                        className="px-2 py-1 bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 rounded-lg text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        Replace PDF
                      </button>
                    </div>
                  ) : (
                    <label className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-2xl cursor-pointer bg-slate-50 hover:bg-amber-50/30 transition-all text-center">
                      <Upload className="w-5 h-5 text-amber-500 mb-1" />
                      <span className="text-xs font-bold text-slate-800">{optimizingEditInvoice ? 'Optimizing invoice image…' : 'Upload or Replace Invoice Document (PDF / Image)'}</span>
                      <span className="text-[10px] text-slate-400 mt-0.5">Click or drag file here</span>
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setEditInvoiceFileName(file.name);
                          setOptimizingEditInvoice(file.type.startsWith('image/'));
                          try {
                            const dataUrl = file.type.startsWith('image/')
                              ? (await compressImageForUpload(file, { preset: 'document' })).dataUrl
                              : await new Promise<string>((resolve, reject) => {
                                  const reader = new FileReader();
                                  reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the invoice file.'));
                                  reader.onerror = () => reject(new Error('Could not read the invoice file.'));
                                  reader.readAsDataURL(file);
                                });
                            const res = await fetch('/api/upload', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({ dataUrl, name: `inv_${Date.now()}_${file.name}` })
                            });
                            const d = await res.json();
                            if (d.url) setEditInvoicePdfUrl(d.url);
                          } catch (error: any) {
                            setEditInvoiceFileName('');
                            alert(error?.message || 'Could not upload invoice document.');
                          } finally {
                            setOptimizingEditInvoice(false);
                          }
                        }}
                      />
                    </label>
                  )}
                </div>

                {(getPiBillingPaymentExpectation(getApprovedPiPaymentBreakdown(editingBillingOrder)) || editingBillingOrder.billingPaymentAmounts) && (
                  <div className="grid grid-cols-2 gap-2">
                    {(['cashAmount', 'bankAmount'] as const).map(field => <label key={field} className="text-xs font-bold">
                      {field === 'cashAmount' ? 'Billed Cash (₹)' : 'Billed Bank (₹)'}
                      <input type="number" min="0" step="0.01" required value={editBillingPaymentInput[field]}
                        onChange={event => { setEditBillingPaymentInput(previous => ({ ...previous, [field]: event.target.value })); setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); setEditBillingErrorMessage(''); }}
                        className="mt-1 w-full rounded-xl border px-2 py-1.5" />
                    </label>)}
                  </div>
                )}
                {(getPiBillingPaymentExpectation(getApprovedPiPaymentBreakdown(editingBillingOrder)) || editingBillingOrder.billingPaymentAmounts) && (
                  <BillingSplitReconciliationStrip invoiceAmount={editInvoiceAmount} payments={editBillingPaymentInput}
                    onRound={(next) => { setEditBillingPaymentInput(next); setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); setEditBillingErrorMessage(''); }} />
                )}

                {/* 4. Billing Notes */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Accounting Notes / Modification Reason (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={editBillingNotes}
                    onChange={(e) => setEditBillingNotes(e.target.value)}
                    placeholder="e.g. Corrected invoice number typo as per Tally ERP entry"
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-amber-500 text-slate-800"
                  />
                </div>

                {editBillingErrorMessage && (
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700">
                    <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                    <span>{editBillingErrorMessage}</span>
                  </div>
                )}
                {editBillingMismatchPrompt && (
                  <div role="alertdialog" aria-label="PI and billing amount mismatch" className="rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-xs text-rose-950">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <div className="min-w-0 flex-1">
                        <strong className="block text-sm">PI Amount and Billing Amount do not match.</strong>
                        <span className="mt-1 block">Approved PI: ₹{editBillingMismatchPrompt.expectedPiAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · Bill: ₹{editBillingMismatchPrompt.finalInvoiceAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} · Difference: ₹{Math.abs(editBillingMismatchPrompt.difference).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        {editBillingMismatchPrompt.paymentComparison && <p className="mt-1 font-bold">
                          Cash expected / billed: ₹{editBillingMismatchPrompt.paymentComparison.cash.expected} / ₹{editBillingMismatchPrompt.paymentComparison.cash.actual} · Bank expected / billed: ₹{editBillingMismatchPrompt.paymentComparison.bank.expected} / ₹{editBillingMismatchPrompt.paymentComparison.bank.actual}
                        </p>}
                        {editBillingPaymentInput.cashAmount !== '' && editBillingPaymentInput.bankAmount !== '' && (() => {
                          const split = compareBillingSplitToInvoice(editInvoiceAmount, editBillingPaymentInput);
                          return split.valid && Math.abs(Number(split.differencePaise)) <= 100 && Number(split.differencePaise) !== 0
                            ? <p className="mt-1 rounded-lg border border-amber-300 bg-amber-100 px-2 py-1.5 text-xs font-bold text-amber-950">Split rounding diff: ₹{Math.abs(Number(split.differencePaise) / 100).toFixed(2)} (Cash ₹{(Number(split.cashPaise) / 100).toFixed(2)} + Bank ₹{(Number(split.bankPaise) / 100).toFixed(2)} = ₹{(Number(split.splitPaise) / 100).toFixed(2)})</p>
                            : null;
                        })()}
                        <label className="mt-2 inline-flex cursor-pointer items-center gap-2 font-bold">
                          <input type="checkbox" checked={forceEditBillingSave} onChange={(e) => setForceEditBillingSave(e.target.checked)} className="h-4 w-4 rounded text-rose-600" />
                          <span>Force to Save</span>
                        </label>
                        <div className="mt-2 flex justify-end gap-2">
                          <button type="button" onClick={() => { setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); }} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-700 cursor-pointer">Cancel</button>
                          <button type="button" disabled={!forceEditBillingSave || editBillingSubmitting} onClick={() => void executeEditBillingSave(true)} className="rounded-lg bg-rose-700 px-3 py-1.5 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer">Force to Save</button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {editBillingSuccessMessage && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2 text-xs text-emerald-700">
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                    <span>{editBillingSuccessMessage}</span>
                  </div>
                )}
              </div>

              <div className="p-3 sm:p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingBillingOrder(null)}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBillingSubmitting}
                  className="px-5 py-2.5 text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl shadow-xs cursor-pointer disabled:opacity-50 flex items-center gap-1.5 transition-all"
                >
                  {editBillingSubmitting ? 'Saving Changes...' : 'Save Updated Billing Details'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
      )}

      {copyToast && (
        <div className="fixed bottom-6 right-6 bg-slate-900 text-white px-4 py-2.5 rounded-xl shadow-2xl z-[9999] flex items-center gap-2 text-xs sm:text-sm font-medium animate-in fade-in slide-in-from-bottom-4">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{copyToast}</span>
        </div>
      )}

      <QrCodeScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={handleScanSuccess}
      />
      {selectedFinishedStockOrder && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/70 p-3">
          <form onSubmit={handlePostFinishedStockChange} data-theme-surface-level="2" className="w-full max-w-xl max-h-[calc(100dvh-2rem)] overflow-hidden rounded-2xl border-2 border-amber-700 bg-white shadow-2xl flex flex-col">
            <div data-theme-navigation className="bg-amber-900 px-4 py-3 text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-black">Finished Stock Change Verification</h3>
                <p className="mt-1 text-xs text-amber-100">Order #{selectedFinishedStockOrder.masterOrderId || selectedFinishedStockOrder.id} • {selectedFinishedStockOrder.finishedStockChangeRequest?.changeQuantity ?? selectedFinishedStockOrder.finishedStockChangeRequest?.readyStockQty} pcs to change from {selectedFinishedStockOrder.finishedStockChangeRequest?.readyStockQty} ready pcs</p>
              </div>
              <button type="button" onClick={() => setSelectedFinishedStockOrder(null)} data-theme-button="close" aria-label="Close finished stock verification" className="p-1.5 rounded-xl cursor-pointer shrink-0">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 p-4 overflow-y-auto">
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <strong className="mb-1 block text-[10px] uppercase tracking-wide">Instruction</strong>
                <span className="whitespace-pre-wrap break-words">{selectedFinishedStockOrder.finishedStockChangeRequest?.notes}</span>
                <p className="mt-2 font-bold">Ready stock: {selectedFinishedStockOrder.finishedStockChangeRequest?.readyStockQty} pcs · Requiring change: {selectedFinishedStockOrder.finishedStockChangeRequest?.changeQuantity ?? selectedFinishedStockOrder.finishedStockChangeRequest?.readyStockQty} pcs</p>
                {selectedFinishedStockOrder.finishedStockChangeRequest?.items?.map(item => (
                  <p key={item.id || item.modelNumber} className="mt-1 text-xs">{item.productName || item.modelNumber}: {item.changeQuantity ?? item.quantity} pcs to change</p>
                ))}
              </div>
              <div className="space-y-1.5">
                <h4 className="text-xs font-black uppercase tracking-wide text-slate-800">Order Item Matrix</h4>
                <OrderItemMatrixTable
                  items={((selectedFinishedStockOrder.items?.length ? selectedFinishedStockOrder.items : selectedFinishedStockOrder.finishedStockChangeRequest?.items) || []).map((item: any) => {
                    const requestItem = (selectedFinishedStockOrder.finishedStockChangeRequest?.items || []).find((entry: any) => String(entry.id || '') === String(item.id || '') || String(entry.modelNumber || '').toUpperCase() === String(item.modelNumber || '').toUpperCase());
                    return { ...item, readyStockQty: item.readyStockQty ?? requestItem?.quantity ?? 0 };
                  })}
                  factoryDivision={selectedFinishedStockOrder.factoryDivision}
                  showTitleHeader={false}
                  highlightReadyStock
                />
              </div>
              <label className="block text-xs font-bold text-slate-700">JV Number *<input required value={finishedJvNumberInput} onChange={event => setFinishedJvNumberInput(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono" placeholder="Enter stock JV voucher number" /></label>
              {finishedJvError && <p role="alert" className="rounded-xl bg-rose-50 p-2 text-xs font-bold text-rose-700">{finishedJvError}</p>}
              <div className="flex justify-end gap-2"><button type="button" onClick={() => setSelectedFinishedStockOrder(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold cursor-pointer">Cancel</button><button type="submit" disabled={finishedJvSubmitting} className="rounded-xl bg-amber-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">{finishedJvSubmitting ? 'Posting…' : 'Verify & Post JV'}</button></div>
            </div>
          </form>
        </div>
      )}
      {viewingInquiryRevision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
          <div data-theme-surface-level="2" className="bg-white w-full max-w-xl max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-indigo-400" />
                <div>
                  <h3 className="font-bold text-sm text-white">Inquiry PI Revision History</h3>
                  <p className="text-[10px] text-indigo-300 font-mono">Inquiry #{viewingInquiryRevision.id} · {viewingInquiryRevision.customerShopName || viewingInquiryRevision.customerName || 'B2B Client'}</p>
                </div>
              </div>
              <button type="button" onClick={() => setViewingInquiryRevision(null)} data-theme-button="close" className="p-1.5 rounded-xl text-slate-400 hover:text-white cursor-pointer" aria-label="Close revision history">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1 touch-auto">
              {getInquiryPiHistory(viewingInquiryRevision).map((revision, index, history) => (
                <article key={revision.id} className="p-4 accounting-card-neutral rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                      Revision #{index + 1} {index === history.length - 1 ? '(Current Active)' : '(Superseded)'}
                    </span>
                    <span className="text-[10px] text-slate-500">{revision.issuedAt ? new Date(revision.issuedAt).toLocaleDateString('en-IN') : 'Date unavailable'}</span>
                  </div>
                  <p className="text-xs text-slate-700"><strong>Status:</strong> {revision.status.replace(/_/g, ' ')}</p>
                  {revision.notes && <p className="text-xs text-slate-700"><strong>Terms:</strong> {revision.notes}</p>}
                  {revision.rejectionReason && <p className="text-xs text-rose-700"><strong>Revision note:</strong> {revision.rejectionReason}</p>}
                  {revision.snapshot && (
                    <button type="button" onClick={() => {
                      setPiInitialSnapshot({ ...revision.snapshot, revisionSourceId: revision.id });
                      setInquiryPiPaymentBreakdown(null);
                      setSelectedInquiryForPi(viewingInquiryRevision);
                      setInquiryPiFile('');
                      setInquiryPiFileName('');
                      setInquiryPiNotes(revision.notes || '');
                      setViewingInquiryRevision(null);
                    }} className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline">
                      Edit as new revision
                    </button>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-1 text-[11px] text-slate-500">
                    <span>Issued by: {revision.issuedBy || 'Accounting'}</span>
                    {revision.fileUrl && (
                      <button
                        type="button"
                        onClick={() => openDocumentViewer({
                          url: revision.fileUrl,
                          title: `Inquiry PI Revision #${index + 1}`,
                          subtitle: `Inquiry #${viewingInquiryRevision.id} · Issued: ${revision.issuedAt}`,
                          customerName: viewingInquiryRevision.customerShopName || viewingInquiryRevision.customerName,
                          fileName: revision.fileName,
                          shareMessage: formatPiSplitShareMessage(revision.paymentBreakdown, getPiShareMessageContext(viewingInquiryRevision)),
                          documentType: 'PI'
                        })}
                        className="text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer transition-colors text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View PI
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
      {['order_pi', 'pi_revisions', 'billing', 'billing_history', 'delivery_without_bill', 'delivery_with_bill', 'delivery_dispatch', 'stock_jv', 'finished_stock_change'].includes(activeNavTab) && <InlineLoadMoreButton hasMore={hasOlderOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}
      {['inquiry_pi_revisions', 'jv_history', 'finished_stock_history', 'pcb_mount_history'].includes(activeNavTab) && <InlineLoadMoreButton hasMore={activeNavTab === 'inquiry_pi' || activeNavTab === 'inquiry_pi_revisions' ? inquiryPiHasMore : activeNavTab === 'finished_stock_history' ? finishedStockJvHasMore : activeNavTab === 'pcb_mount_history' ? mountPcbHistoryHasMore : stockJvHasMore} loading={loadingAccountingHistory} onClick={() => { void loadNextAccountingHistoryPage(); }} label="Load more history records" loadingLabel="Loading history…" />}
    </OperationalDashboardLayout>
  );
};

function ManualPiPaymentFields({ value, onChange }: {
  value: Record<string, number | string> | null;
  onChange: (breakdown: Record<string, number | string>) => void;
}) {
  return (
    <fieldset className="grid grid-cols-2 gap-2 rounded-xl border px-3 py-2 text-xs">
      <legend className="font-bold">Uploaded PI payment amounts for this order</legend>
      {(['cashAmount', 'bankAmount'] as const).map(field => (
        <label key={field} className="font-semibold">
          {field === 'cashAmount' ? 'Cash (₹)' : 'Bank (₹)'}
          <input type="number" min="0" step="0.01" required value={value?.[field] ?? ''}
            className="mt-1 w-full rounded-lg border px-2 py-1.5"
            onChange={event => {
              const inputs = { cashAmount: value?.cashAmount ?? '', bankAmount: value?.bankAmount ?? '', [field]: event.target.value };
              const cash = Number(inputs.cashAmount);
              const bank = Number(inputs.bankAmount);
              const totalAmount = Math.round((cash + bank) * 100) / 100;
              onChange({
                ...inputs, totalAmount, billingComparableTotal: totalAmount,
                bankPercent: totalAmount ? bank * 100 / totalAmount : 0,
                paymentMode: cash && bank ? 'split' : cash ? 'cash' : 'bank'
              });
            }} />
        </label>
      ))}
      <div className="col-span-2 font-bold">Total: ₹{Number(value?.totalAmount || 0).toFixed(2)}</div>
    </fieldset>
  );
}

export const AccountingDashboardPage: React.FC<AccountingDashboardPageProps> = (props) => (
  <AccountingDashboardPageBoundary>
    <AccountingDashboardPageContent {...props} />
  </AccountingDashboardPageBoundary>
);


function BillingSplitReconciliationStrip({ invoiceAmount, payments, onRound }: {
  invoiceAmount: string;
  payments: { cashAmount: string; bankAmount: string };
  onRound: (value: { cashAmount: string; bankAmount: string }) => void;
}) {
  const split = compareBillingSplitToInvoice(invoiceAmount, payments);
  const format = (value: number) => (value / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (!String(invoiceAmount || '').trim()) return <p role="status" className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] font-bold text-slate-700">Enter the Invoice Amount to see the live Cash + Bank reconciliation.</p>;
  if (!Number.isFinite(Number(invoiceAmount)) || Number(invoiceAmount) <= 0) return <p role="status" className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] font-bold text-rose-800">Enter a valid positive Invoice Amount.</p>;
  if (!split.valid) return <p role="status" className="rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-2 text-[11px] font-bold text-rose-800">Enter valid non-negative Cash and Bank amounts.</p>;
  const difference = Number(split.differencePaise);
  const tone = difference === 0 ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : Math.abs(difference) <= 100 ? 'border-amber-300 bg-amber-50 text-amber-950' : 'border-rose-300 bg-rose-50 text-rose-900';
  const adjustedBankPaise = Number(split.invoicePaise) - Number(split.cashPaise);
  const canRound = difference !== 0 && Math.abs(difference) <= 100 && adjustedBankPaise >= 0;
  return <div className={`rounded-lg border px-2.5 py-2 text-[11px] font-bold ${tone}`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span>Cash + Bank: ₹{format(Number(split.splitPaise))} · Invoice: ₹{format(Number(split.invoicePaise))} · Diff: ₹{format(Math.abs(difference))}</span>
      {canRound && <button type="button" onClick={() => onRound({ cashAmount: payments.cashAmount, bankAmount: (adjustedBankPaise / 100).toFixed(2) })} className="rounded-md border border-current bg-white/80 px-2 py-1 text-[10px] font-black text-slate-900">Round to match ₹{format(Number(split.invoicePaise))}</button>}
    </div>
  </div>;
}
