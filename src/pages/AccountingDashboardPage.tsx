Warning: truncated output (original token count: 72354)
Total output lines: 4439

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
import { compareFinalInvoiceToPi, getPiBillingPaymentExpectation } from '../utils/billingReconciliation';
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
    orders: false, inquiries: false, material: false, finished: false, pcb: false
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
  const [billingMismatchPrompt, setBillingMismatchPrompt] = useState<{ expectedPiAmount: number; finalInvoiceAmount: number; difference: number; splitDelivery?: boolean; paymentComparison?: { cash: { expected: number; actual: number }; bank: { expected: number; actual: number } } } | null>(null);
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
  const [editBillingMismatchPrompt, setEditBillingMismatchPrompt] = useState<{ expectedPiAmount: number; finalInvoiceAmount: number; difference: number; paymentComparison?: { cash: { expected: number; actual: number }; bank: { expected: number; actual: number } } } | null>(null);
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

  const fetchOrdersWithRetry = async (url: string, signal?: AbortSignal): Promise<Response> => {
    let lastError: unknown = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        signal?.throwIfAborted();
        const response = await fetch(url, { cache: 'no-store', signal });
        if (response.status < 500 || attempt === 2) return response;
        lastError = new Error(`Orders request failed (HTTP ${response.status}).`);
      } catch (error) {
        lastError = error;
        if (signal?.aborted || attempt === 2) throw error;
      }
      await new Promise(resolve => window.setTimeout(resolve, 300 * (attempt + 1)));
    }
    throw lastError instanceof Error ? lastError : new Error('Orders request failed.');
  };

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
    const preservePendingInquiryPisForQuery = inquiryPiLoadedQueryRef.current === search;
    const pendingInquiryPisResultPromise = preservePendingInquiryPisForQuery
      ? Promise.resolve(null)
      : (async () => {
          let cursor = '';
          let records: EnquiryRecord[] = [];
          let pendingTotal = 0;
          for (let pageIndex = 0; pageIndex < 20; pageIndex += 1) {
            const params = new URLSearchParams({ status: 'pending', limit: '50', q: search });
            if (cursor) params.set('cursor', cursor);
            const response = await fetch(`/api/crm/inquiry-pis?${params.toString()}`, { signal });
            if (!response.ok) throw new Error(`Inquiry PI pending request failed (HTTP ${response.status}).`);
            const payload = await response.json();
            records = records.concat(Array.isArray(payload) ? payload : payload.records || []);
            pendingTotal = Number(payload.pendingTotal ?? records.length);
            if (!payload.hasMore || !payload.nextCursor) break;
            cursor = String(payload.nextCursor);
          }
          return { records, pendingTotal };
        })().then(payload => {
          if (!isCurrent()) return;
          setPendingInquiryPiRecords(payload.records.filter((entry: any) =>
            entry.inquiryPiRequired && entry.status !== 'converted' && !entry.wonOrderId &&
            ['PENDING', 'NONE', 'REJECTED', ''].includes(String(entry.inquiryPiStatus || '').toUpperCase())
          ));
          setInquiryPiPendingTotal(payload.pendingTotal);
          inquiryPiLoadedQueryRef.current = search;
        }).catch(error => {
          if (isCurrent()) console.warn('Inquiry PI pending fetch warning in accounting:', error);
        });
    const ordersResultPromise = settle(fetchOrdersWithRetry(`/api/orders?window=initial&limit=20&pendingFirst=1&piHistoryMonth=${month}&month=${month}&orderMonth=${month}&q=${query}`, signal)).then(async ordersResult => {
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

    const inquiriesResultPromise = settle(fetch(`/api/crm/inquiry-pis?status=done&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async inquiriesResult => {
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
        } catch (err) { console.warn('Inquiry PIs response warning in accounting:', err); }
      } else if (inquiriesResult.status === 'rejected') {
        console.warn('Inquiry PIs fetch warning in accounting:', inquiriesResult.reason);
      }
    });

    const stockJvResultPromise = settle(fetch(`/api/accounting/stock-jv-history?recordType=MATERIAL_ISSUE&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async stockJvResult => {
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
        } catch (err) { console.warn('Stock JV history response warning in accounting:', err); }
      } else if (stockJvResult.status === 'rejected') {
        console.warn('Stock JV history fetch warning in accounting:', stockJvResult.reason);
      }
    });

    const finishedStockHistoryResultPromise = settle(fetch(`/api/accounting/stock-jv-history?recordType=FINISHED_STOCK_CHANGE&limit=20&historyMonth=${month}&q=${query}`, { signal })).then(async finishedStockHistoryResult => {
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
        } catch (err) { console.warn('Finished stock JV history response warning in accounting:', err); }
      } else if (finishedStockHistoryResult.status === 'rejected') {
        console.warn('Finished stock JV history fetch warning in accounting:', finishedStockHistoryResult.reason);
      }
    });

    const mountingResultPromise = settle(fetch(`/api/accounting/mounting-pcb?limit=20&stockJournalHistoryMonth=${month}&stockJournalHistoryOnly=${pcbJournalLoadedQueryRef.current === search ? '1' : '0'}&q=${query}`, { signal })).then(async mountingResult => {
      if (!isCurrent()) return;
      if (mountingResult.status === 'fulfilled' && mountingResult.value.ok) {
        try {
          const data = await mountingResult.value.json();
          if (!isCurrent()) return;
          if (Array.isArray(data.mountingPcbStockJournals)) {
            const incomingJournals = data.mountingPcbStockJournals;
            const pendingJournals = incomingJournals.filter((journal: any) => journal.status === 'PENDING' || journal.status === 'REVERSAL_PENDING');
            const monthHistory = incomingJournals.filter((journal: any) => journal.status !== 'PENDING' && journal.status !== 'REVERSAL_PENDING');
            const preservePendingPcbJournals = pcbJournalLoadedQueryRef.current === search;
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
        } catch (err) { console.warn('PCB mounting response warning in accounting:', err); }
      } else if (mountingResult.status === 'rejected') {
        console.warn('PCB mounting fetch warning in accounting:', mountingResult.reason);
      }
    });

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

  const loadNextAccountingHistoryPage = async (): Promise<boolean> => {
    if (loadingAccountingHistory) return false;
    setLoadingAccountingHistory(true);
    try {
      const requests: Array<{ kind: 'inquiry' | 'stock-jv' | 'finished-stock-jv' | 'pcb'; promise: Promise<Response> }> = [];
      if (activeNavTab === 'inquiry_pi_revisions' && inquiryPiHasMore && inquiryPiCursor) requests.push({ kind: 'inquiry', promise: fetch(`/api/crm/inquiry-pis?status=done&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(inquiryPiCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      if (activeNavTab === 'jv_history' && stockJvHasMore && stockJvCursor) requests.push({ kind: 'stock-jv', promise: fetch(`/api/accounting/stock-jv-history?recordType=MATERIAL_ISSUE&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(stockJvCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
      if (activeNavTab === 'finished_stock_history' && finishedStockJvHasMore && finishedStockJvCursor) requests.push({ kind: 'finished-stock-jv', promise: fetch(`/api/accounting/stock-jv-history?recordType=FINISHED_STOCK_CHANGE&limit=20&historyMonth=${orderMonth}&cursor=${encodeURIComponent(finishedStockJvCursor)}&q=${encodeURIComponent(searchQuery.trim())}`) });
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
      const params = new URLSearchParams({ window: 'older', limit: '20', pendingFirst: '1', piHistoryMonth: orderMonth, month: orderMonth, orderMonth, q: searchQuery.trim() });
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
    void loadData();
    const stopRefreshListener = onAppDataRefresh(() => { void loadData(true); });
    const stopBackgroundRefresh = registerBackgroundRefresh(() => loadData(true), 30000);
    return () => {
      stopRefreshListener();
      stopBackgroundRefresh();
      accountingRequestRef.current?.abort();
    };
  }, []);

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
  }, [orders, orderPiPendingOrders, stockJvPendingOrders, bil…42354 tokens truncated…                    type="button"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs">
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
                <div key={idx} className="p-4 accounting-card-neutral rounded-2xl border border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                      Revision #{rev.revisionNumber} {idx === (viewingRevisionOrder.piRevisions?.length || 1) - 1 ? '(Current Active)' : '(Superseded)'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">{rev.createdAt?.slice(0, 10)}</span>
                  </div>

                  <p className="text-xs text-slate-700"><strong>Terms:</strong> {rev.accountingMessage || ''}</p>
                  {rev.snapshot && (
                    <button type="button" onClick={() => {
                      setPiInitialSnapshot({ ...rev.snapshot, revisionSourceId: rev.id });
                      setSelectedOrderForPi(viewingRevisionOrder);
                      setPiChangeReason(`Revision based on #${rev.revisionNumber}`);
                      setPiPaymentBreakdown(null);
                      setPiFileUrl('');
                      setPiFileName('');
                      setViewingRevisionOrder(null);
                    }} className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline">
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
                        className="text-indigo-600 hover:text-indigo-800 font-bold flex items-center gap-1 cursor-pointer transition-colors text-xs"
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
                      onChange={(e) => { setEditInvoiceAmount(e.target.value); setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); }}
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
                        onChange={event => { setEditBillingPaymentInput(previous => ({ ...previous, [field]: event.target.value })); setEditBillingMismatchPrompt(null); setForceEditBillingSave(false); }}
                        className="mt-1 w-full rounded-xl border px-2 py-1.5" />
                    </label>)}
                  </div>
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
