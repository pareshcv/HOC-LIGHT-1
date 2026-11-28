import { InlineLoadMoreButton } from '../components/common/InlineLoadMoreButton';
import { beginOrderWriteAttempt } from '../utils/orderWriteIdempotency';
import { onAppDataRefresh } from '../utils/appDataRefresh';
import React, { useState, useEffect } from 'react';
import { useDashboardSnapshotState } from '../utils/dashboardSnapshotState';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { useDocumentViewer } from '../context/DocumentViewerContext';
import { EnquiryRecord, OrderRecord, Product } from '../types';
import { classifyFactoryOrderTab, getOrderStatusPresentation } from '../utils/crmOrderStatusUtils';
import { getAppNavigationSnapshotValue, isAppNavigationState, pushAppNavigationSnapshot } from '../utils/appNavigationHistory';
import {
  getAlternatingOrderCardClass,
  isOrderCancelled,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys
} from '../utils/universalOrderItemUtils';
import { sortByNewestFirst } from '../utils/pipelineDateUtils';
import { sortOrdersUniversally } from '../utils/orderSortingUtils';
import { WhatsAppToggleCheckbox } from '../components/common/WhatsAppToggleCheckbox';
import { 
  User, 
  Store, 
  Phone, 
  Mail, 
  MapPin, 
  Building2, 
  Hash, 
  ShieldCheck, 
  MessageSquare, 
  Briefcase, 
  Package, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  ShoppingBag, 
  Plus, 
  ExternalLink, 
  Send,
  Edit,
  Save,
  ArrowRight,
  FileText,
  Key,
  Lock,
  Eye,
  EyeOff,
  Truck,
  Check,
  X,
  Download,
  AlertTriangle,
  Bell
} from 'lucide-react';
import { PhotoUploadInput } from '../components/common/PhotoUploadInput';
import { UserAvatar } from '../components/common/UserAvatar';
import { OrderStagePhotosGrid } from '../components/dashboard/OrderStagePhotosGrid';
import { NotificationCenter } from '../components/dashboard/NotificationCenter';
import { getNotificationCategory, getNotificationCategoryForTab, highlightNotificationTarget, useNotificationCategoryRead, useNotificationTargetListener } from '../utils/notificationNavigation';

export interface CustomerDashboardPageProps {
  setCurrentView?: (view: string, slug?: string) => void;
  overrideCustomer?: any;
}

export const CustomerDashboardPage: React.FC<CustomerDashboardPageProps> = ({ setCurrentView, overrideCustomer }) => {
  const { currentUser: authenticatedCustomer, assignedRep, updateCustomerProfile, logout, isOrderingBlockedDueToRep } = useCustomerAuth();
  const currentUser = overrideCustomer || authenticatedCustomer;
  const { products, openEnquiryModal, settings } = useCatalogue();
  const { openDocumentViewer } = useDocumentViewer();

  const [activeTab, setActiveTabState] = useState<'profile' | 'inquiries' | 'orders' | 'new_order' | 'password'>(() => getAppNavigationSnapshotValue('hocCustomerTab', 'inquiries', ['profile', 'inquiries', 'orders', 'new_order', 'password'] as const));
  const setActiveTab = (next: React.SetStateAction<typeof activeTab>) => {
    const resolved = typeof next === 'function' ? next(activeTab) : next;
    if (resolved !== activeTab) pushAppNavigationSnapshot({ hocCustomerTab: resolved });
    setActiveTabState(resolved);
  };
  useEffect(() => {
    const restoreTab = (event: PopStateEvent) => {
      if (isAppNavigationState(event.state) && typeof event.state.hocCustomerTab === 'string') {
        setActiveTabState(event.state.hocCustomerTab as typeof activeTab);
      }
    };
    window.addEventListener('popstate', restoreTab);
    return () => window.removeEventListener('popstate', restoreTab);
  }, []);
  useNotificationCategoryRead('CUSTOMER', getNotificationCategoryForTab('CUSTOMER', activeTab));
  useNotificationTargetListener(['customer-dashboard'], target => {
    const category = getNotificationCategory({ ...target, role: 'CUSTOMER' });
    setActiveTab(category === 'inquiries' ? 'inquiries' : 'orders');
    highlightNotificationTarget(target);
  });
  const [inquiries, setInquiries] = useDashboardSnapshotState<EnquiryRecord[]>('customer-dashboard:inquiries', []);
  const [orders, setOrders] = useDashboardSnapshotState<OrderRecord[]>('customer-dashboard:orders', []);
  const [olderOrderCursor, setOlderOrderCursor] = useState<string | null>(null);
  const [hasMoreOrders, setHasMoreOrders] = useState(false);
  const [olderInquiryCursor, setOlderInquiryCursor] = useState<string | null>(null);
  const [hasMoreInquiries, setHasMoreInquiries] = useState(false);
  const [loadingOlderOrders, setLoadingOlderOrders] = useState(false);
  const [loadingOlderInquiries, setLoadingOlderInquiries] = useState(false);
  const [loading, setLoading] = useState(false);

  // Change Password Form State
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showOldPass, setShowOldPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [passLoading, setPassLoading] = useState(false);
  const [passSuccess, setPassSuccess] = useState('');
  const [passError, setPassError] = useState('');

  // Edit Profile Form State
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [profileForm, setProfileForm] = useState({
    fullName: currentUser?.fullName || '',
    shopName: currentUser?.shopName || '',
    email: currentUser?.email || '',
    address: currentUser?.address || '',
    area: currentUser?.area || '',
    city: currentUser?.city || '',
    state: currentUser?.state || '',
    pincode: currentUser?.pincode || '',
    gstNumber: currentUser?.gstNumber || '',
    businessType: currentUser?.businessType || '',
    photoUrl: currentUser?.photoUrl || currentUser?.shopLogoUrl || ''
  });
  const [profileSuccess, setProfileSuccess] = useState('');

  // Quick Order Request Form State
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || '');
  const [orderQuantity, setOrderQuantity] = useState('50 pieces');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState<string | null>(null);
  const [sendWhatsapp, setSendWhatsapp] = useState(true);

  // Cancellation Request State
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelFeedback, setCancelFeedback] = useState<string | null>(null);

  const handleRequestCancellation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelOrderId || !cancelReason.trim()) return;
    setCancelSubmitting(true);
    try {
      const res = await fetch(`/api/orders/${cancelOrderId}/requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'CANCELLATION',
          requesterId: currentUser?.id || currentUser?.mobile || 'customer',
          requesterName: currentUser?.fullName || currentUser?.shopName || 'Valued Customer',
          requesterRole: 'CUSTOMER',
          reason: cancelReason.trim(),
          priority: 'NORMAL'
        })
      });
      const data = await res.json();
      setCancelSubmitting(false);
      if (res.ok && data.success) {
        setCancelFeedback(`Cancellation request submitted for Order #${cancelOrderId}. Admin review pending.`);
        setCancelOrderId(null);
        setCancelReason('');
        fetchUserData();
        setTimeout(() => setCancelFeedback(null), 5000);
      } else {
        alert(data.error || 'Failed to submit cancellation request');
      }
    } catch {
      setCancelSubmitting(false);
      alert('Network error submitting cancellation request');
    }
  };

  useEffect(() => {
    if (currentUser) {
      setProfileForm({
        fullName: currentUser.fullName,
        shopName: currentUser.shopName,
        email: currentUser.email,
        address: currentUser.address,
        area: currentUser.area,
        city: currentUser.city,
        state: currentUser.state,
        pincode: currentUser.pincode,
        gstNumber: currentUser.gstNumber || '',
        businessType: currentUser.businessType || '',
        photoUrl: currentUser.photoUrl || currentUser.shopLogoUrl || ''
      });
      fetchUserData(false);

      // Silent background synchronization every 8 seconds & on window focus
      const stopRefreshListener = onAppDataRefresh(() => { void fetchUserData(true); });
      const syncInterval = window.setInterval(() => { void fetchUserData(true); }, 8000);

      const handleWindowFocus = () => {
        fetchUserData(true);
      };
      window.addEventListener('focus', handleWindowFocus);

      return () => {
        stopRefreshListener();
        clearInterval(syncInterval);
        window.removeEventListener('focus', handleWindowFocus);
      };
    }
  }, [currentUser]);

  const fetchUserData = async (isSilent = false) => {
    if (!currentUser) return;
    if (!isSilent) setLoading(true);
    try {
      const safeJson = async (res: Response) => {
        if (!res.ok) return null;
        const ct = res.headers.get('content-type');
        if (ct && ct.includes('application/json')) {
          try { return await res.json(); } catch { return null; }
        }
        return null;
      };

      const [inqRes, ordRes] = await Promise.all([
        fetch(`/api/crm/enquiries?customerId=${encodeURIComponent(currentUser.id)}&limit=50`).catch(() => null),
        fetch(`/api/orders?customerId=${encodeURIComponent(currentUser.id)}&window=initial&limit=50&pendingFirst=1`).catch(() => null)
      ]);
      if (inqRes) {
        const d = await safeJson(inqRes);
        if (d && (Array.isArray(d) || Array.isArray(d.records))) {
          const pageRecords = Array.isArray(d) ? d : d.records;
          const sortedInquiries = pageRecords.slice().sort(sortByNewestFirst);
          setHasMoreInquiries(Boolean(d.hasMore));
          setOlderInquiryCursor(d.nextCursor || null);
          setInquiries(prev => {
            if (JSON.stringify(prev) !== JSON.stringify(sortedInquiries)) {
              return sortedInquiries;
            }
            return prev;
          });
        }
      }
      if (ordRes) {
        const d = await safeJson(ordRes);
        if (d && (Array.isArray(d) || Array.isArray(d.orders))) {
          const pageRecords: OrderRecord[] = (Array.isArray(d) ? d : d.orders) as OrderRecord[];
          const sortedOrders = sortOrdersUniversally(pageRecords.slice(), 'NEWEST_FIRST');
          setHasMoreOrders(Boolean(d.hasMore));
          setOlderOrderCursor(d.nextCursor || null);
          setOrders(prev => {
            if (JSON.stringify(prev) !== JSON.stringify(sortedOrders)) {
              return sortedOrders;
            }
            return prev;
          });
        }
      }
    } catch (e) {
      console.error('Error fetching customer data:', e);
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  const loadOlderOrders = async (): Promise<boolean | null> => {
    if (!currentUser || !hasMoreOrders || !olderOrderCursor || loadingOlderOrders) return false;
    setLoadingOlderOrders(true);
    try {
      const params = new URLSearchParams({ customerId: currentUser.id, window: 'older', limit: '50', cursor: olderOrderCursor, pendingFirst: '1' });
      const response = await fetch(`/api/orders?${params.toString()}`);
      if (!response.ok) return null;
      const data = await response.json();
      const page: OrderRecord[] = Array.isArray(data) ? data : data.orders || [];
      setOrders(current => sortOrdersUniversally([...current, ...page], 'NEWEST_FIRST'));
      setHasMoreOrders(Boolean(data.hasMore));
      setOlderOrderCursor(data.nextCursor || null);
      return Boolean(data.hasMore);
    } catch { return null; } finally { setLoadingOlderOrders(false); }
  };

  const loadOlderInquiries = async (): Promise<boolean | null> => {
    if (!currentUser || !hasMoreInquiries || !olderInquiryCursor || loadingOlderInquiries) return false;
    setLoadingOlderInquiries(true);
    try {
      const params = new URLSearchParams({ customerId: currentUser.id, limit: '50', cursor: olderInquiryCursor });
      const response = await fetch(`/api/crm/enquiries?${params.toString()}`);
      if (!response.ok) return null;
      const data = await response.json();
      const page: EnquiryRecord[] = data.records || [];
      setInquiries(current => [...current, ...page].sort(sortByNewestFirst));
      setHasMoreInquiries(Boolean(data.hasMore));
      setOlderInquiryCursor(data.nextCursor || null);
      return Boolean(data.hasMore);
    } catch { return null; } finally { setLoadingOlderInquiries(false); }
  };


  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateCustomerProfile(profileForm);
    if (res.success) {
      setIsEditingProfile(false);
      setProfileSuccess('Profile details successfully updated!');
      setTimeout(() => setProfileSuccess(''), 4000);
    } else {
      alert(res.error || 'Failed to update profile');
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (isOrderingBlockedDueToRep) {
      alert(`Ordering is temporarily paused because your assigned sales representative (${assignedRep?.name || 'Representative'}) is currently inactive. Please contact administration.`);
      return;
    }
    setOrderSubmitting(true);

    const product = products.find(p => p.id === selectedProductId) || products[0];
    const orderPayload = {
      customerId: currentUser.id,
      items: [
        {
          productId: product?.id,
          productName: product?.name || 'LED Luminaire',
          modelNumber: product?.modelNumber || '101',
          quantity: orderQuantity,
          notes: orderNotes
        }
      ],
      totalQuantity: orderQuantity,
      notes: orderNotes
    };
    const idempotencyAttempt = beginOrderWriteAttempt(`customer-order:${currentUser.id}`, orderPayload);

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyAttempt.key },
        body: JSON.stringify(orderPayload)
      });

      idempotencyAttempt.settle(res.status);
      const data = await res.json();
      setOrderSubmitting(false);

      if (res.ok) {
        setOrderSuccess(sendWhatsapp ? data.whatsappUrl || null : null);
        fetchUserData();
      } else {
        alert(data.error || 'Failed to submit order');
      }
    } catch (err) {
      setOrderSubmitting(false);
      alert('Network error submitting order');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');

    if (!oldPassword.trim()) {
      setPassError('Please enter your current password.');
      return;
    }
    if (newPassword.trim().length < 4) {
      setPassError('New password must be at least 4 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPassError('New password and confirm password do not match.');
      return;
    }

    setPassLoading(true);
    try {
      const res = await fetch('/api/auth/customer/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser?.id,
          oldPassword: oldPassword.trim(),
          newPassword: newPassword.trim()
        })
      });
      const data = await res.json();
      setPassLoading(false);

      if (res.ok) {
        setPassSuccess('Your password has been changed successfully! Please use this new password on your next login.');
        setOldPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPassError(data.error || 'Failed to change password. Please verify your current password.');
      }
    } catch (e) {
      setPassLoading(false);
      setPassError('Network error while changing password. Please try again.');
    }
  };

  if (!currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <p className="text-[var(--theme-muted)]">Please sign in to view your Customer Dashboard.</p>
        </div>
      </div>
    );
  }

  // Active Sales Rep WhatsApp link
  const repRaw = assignedRep?.whatsappNumber || assignedRep?.mobile || currentUser.assignedSalesRepWhatsApp || currentUser.assignedSalesRepMobile || '';
  const cleanRepDigits = repRaw.replace(/[^0-9]/g, '').slice(-10);
  const repWhatsApp = cleanRepDigits ? `91${cleanRepDigits}` : '';
  const directRepWhatsAppMsg = encodeURIComponent(
    `Hello ${assignedRep?.name || currentUser.assignedSalesRepName}!\n\n` +
    `I am ${currentUser.fullName} from *${currentUser.shopName}* (City: ${currentUser.city}).\n` +
    `My Registered Reference ID is: ${currentUser.referenceId}.\n\n` +
    `I would like to inquire about HOC lighting models and current B2B project rates.`
  );
  const repWhatsAppUrl = `https://wa.me/${repWhatsApp}?text=${directRepWhatsAppMsg}`;

  return (
    <div id="customer-dashboard-layout" data-theme-scope="customer" className="min-h-screen py-4 sm:py-8 px-1.5 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-4 sm:space-y-6">

        {/* Top Header Card */}
        <div data-theme-surface-level="2" className="bg-white rounded-2xl shadow-sm border border-slate-200 p-3.5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <UserAvatar
              src={currentUser.photoUrl || currentUser.shopLogoUrl}
              name={currentUser.shopName}
              size="lg"
              status={currentUser.status}
              className="shrink-0"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">{currentUser.shopName}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                  Active B2B Member
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Contact: <strong className="text-slate-800">{currentUser.fullName}</strong> • Mobile: +91 {currentUser.mobile} • City: {currentUser.city}, {currentUser.state}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (setCurrentView) setCurrentView('home');
                window.location.hash = '';
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Package className="w-4 h-4" />
              <span>Explore Categories / Home</span>
            </button>
            <button
              onClick={logout}
              data-theme-button="logout"
              className="px-3.5 py-2 border border-slate-300 hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-xl transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Assigned Sales Representative Card (Mandatory Routing Highlight) */}
        <div data-customer-representative-card="true" className="bg-gradient-to-r from-slate-900 via-slate-800 to-amber-950 text-white rounded-2xl p-6 shadow-md border border-slate-700">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-amber-400" />
                <span className="text-xs uppercase font-bold tracking-wider text-amber-400">
                  Your Dedicated Sales Representative
                </span>
              </div>
              <h2 className="text-xl font-bold text-white">
                {assignedRep?.name || currentUser.assignedSalesRepName}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
                <span>Employee ID: <strong className="text-white font-mono">{assignedRep?.employeeId || 'HOC-SR-101'}</strong></span>
                <span>Reference ID (Mobile): <strong className="text-amber-300 font-mono">+91 {currentUser.referenceId}</strong></span>
                <span>Location: <strong className="text-white">{assignedRep?.city || currentUser.city}</strong></span>
              </div>
              <p className="text-xs text-slate-300">
                ✨ Any enquiry or quote you submit is routed directly to this representative's dashboard & WhatsApp.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <a
                href={repWhatsAppUrl}
                target="_blank"
                rel="noreferrer"
                data-theme-button="whatsapp" className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-500/30 flex items-center gap-2 transition-all hover:scale-105 active:scale-95"
              >
                <MessageSquare className="w-4 h-4 fill-white" />
                <span>Chat on WhatsApp</span>
                <ExternalLink className="w-3 h-3" />
              </a>

              <a
                href={`tel:+91${currentUser.referenceId}`}
                data-theme-button="success" className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs rounded-xl border border-slate-600 flex items-center gap-2 transition-colors"
              >
                <Phone className="w-4 h-4 text-amber-400" />
                <span>Call Representative</span>
              </a>
            </div>
          </div>
        </div>

        {/* Navigation Tabs - Horizontally scrollable on mobile */}
        <div data-theme-surface-level="2" role="tablist" aria-label="Customer dashboard sections" className="flex border-b rounded-t-xl p-2 gap-2 text-xs sm:text-sm font-semibold overflow-x-auto scrollbar-thin">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'inquiries'}
            data-theme-stage-tab="true"
            onClick={() => setActiveTab('inquiries')}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            <span>My Inquiries ({inquiries.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'orders'}
            data-theme-stage-tab="true"
            onClick={() => setActiveTab('orders')}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Order Requests ({orders.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'new_order'}
            data-theme-stage-tab="true"
            onClick={() => setActiveTab('new_order')}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Quick Order / Quote</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            data-theme-stage-tab="true"
            onClick={() => setActiveTab('profile')}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <User className="w-4 h-4" />
            <span>Shop Profile</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={false}
            data-theme-stage-tab="true"
            onClick={() => window.dispatchEvent(new Event('hoc-open-notification-shade'))}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            <span>Notifications</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'password'}
            data-theme-stage-tab="true"
            onClick={() => {
              setActiveTab('password');
              setPassError('');
              setPassSuccess('');
            }}
            className="py-2.5 px-4 rounded-xl border flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Key className="w-4 h-4" />
            <span>Change Password</span>
          </button>
        </div>

        {/* Tab Content Panels */}
        <div data-theme-surface-level="2" className="bg-white rounded-b-xl shadow-sm border border-t-0 border-slate-200 p-2.5 sm:p-6">

          {/* TAB 1: MY INQUIRIES */}
          {activeTab === 'inquiries' && (
            <div className="space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Inquiries History</h3>
                  <p className="text-xs text-slate-500">
                    All inquiries automatically linked to your seller: {assignedRep?.name || currentUser.assignedSalesRepName}
                  </p>
                </div>
                <button
                  onClick={() => openEnquiryModal(null)}
                  className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Inquiry</span>
                </button>
              </div>

              {inquiries.length === 0 ? (
                <div data-theme-surface-level="3" className="w-full text-center px-3 py-8 sm:p-12 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                  <MessageSquare className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">No inquiries placed yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Explore products in our catalog and click "Inquire on WhatsApp" or "Request Quote".
                  </p>
                  <button
                    onClick={() => {
                      if (setCurrentView) {
                        setCurrentView('home');
                      }
                      window.location.hash = '';
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="mt-4 px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg shadow cursor-pointer transition-colors"
                  >
                    Explore Categories Now →
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {inquiries.map((inq, inquiryIndex) => (
                    <div key={inq.id} id={`enquiry-card-${inq.id}`} data-enquiry-id={inq.id} className={`py-4 px-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${getAlternatingOrderCardClass(inquiryIndex)}`}>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-slate-900">
                            Model {inq.modelNumber || inq.productModel}: {inq.productName}
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            inq.status === 'converted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : inq.status === 'contacted'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {inq.status}
                          </span>
                        </div>
                        {inq.selectedVariant && (
                          <p className="text-xs text-slate-600">
                            <strong>Specification:</strong> {inq.selectedVariant}
                          </p>
                        )}
                        {inq.message && (
                          <p className="text-xs text-slate-500 italic">
                            "{inq.message}"
                          </p>
                        )}
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-0.5">
                          <span>Date: {inq.date || inq.createdAt?.slice(0, 10)} {inq.time}</span>
                          <span>•</span>
                          <span>Assigned Seller: {inq.salesRepName || currentUser.assignedSalesRepName}</span>
                        </div>
                      </div>

                      <div className="shrink-0">
                        <a
                          href={repWhatsAppUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Chat with Seller</span>
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'inquiries' && <InlineLoadMoreButton hasMore={hasMoreInquiries} loading={loadingOlderInquiries} onClick={() => { void loadOlderInquiries(); }} label="Load more inquiries" loadingLabel="Loading inquiries…" />}

          {/* TAB 2: MY ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-3 sm:space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Order Requests History</h3>
                  <p className="text-xs text-slate-500">
                    Commercial orders submitted directly to your assigned sales representative.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isOrderingBlockedDueToRep}
                  onClick={() => setActiveTab('new_order')}
                  className={`px-3.5 py-1.5 font-bold text-xs rounded-lg shadow-sm flex items-center gap-1.5 transition-all ${
                    isOrderingBlockedDueToRep
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer'
                  }`}
                >
                  {isOrderingBlockedDueToRep ? (
                    <>
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                      <span>Ordering Paused</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Place Order Request</span>
                    </>
                  )}
                </button>
              </div>

              {/* Inactive Sales Representative Notice */}
              {isOrderingBlockedDueToRep && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 text-amber-950 rounded-2xl flex items-start gap-3 text-xs font-semibold animate-in fade-in">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-extrabold text-amber-900 block text-sm">⚠️ Ordering Temporarily Paused</span>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Your shop is assigned to Sales Representative <strong>{assignedRep?.name || 'Representative'}</strong>, whose account is currently inactive. You can continue viewing products and order history, but new order submissions are temporarily paused. Please contact our central administration to reassign your account.
                    </p>
                    <a
                      href={`https://wa.me/${String(settings.whatsappNumber || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello Admin, my assigned sales representative (${assignedRep?.name || 'Representative'}) is inactive. Please assist with reassigning my shop account (${currentUser?.shopName || 'Shop'}).`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg mt-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Contact Factory Admin on WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}

              {cancelFeedback && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs rounded-xl flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{cancelFeedback}</span>
                </div>
              )}

              {orders.length === 0 ? (
                <div data-theme-surface-level="3" className="w-full text-center px-3 py-8 sm:p-12 bg-slate-50 rounded-xl border border-dashed border-slate-300">
                  <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-slate-700">No order requests placed yet</p>
                  <p className="text-xs text-slate-400 mt-1">
                    Ready to place a project or stock requirement? Use our Quick Order form.
                  </p>
                  <button
                    onClick={() => setActiveTab('new_order')}
                    className="mt-4 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-xs rounded-lg shadow cursor-pointer"
                  >
                    Create Quick Order Request →
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {orders.map((ord, orderIndex) => {
                    const approvedPi = ord.customerVisiblePi;
                    const isCancelledOrRejected = classifyFactoryOrderTab(ord) === 'cancelled_rejected' ||
                      String(ord.factoryStage || '').trim().toLowerCase() === 'rejected';
                    const pendingCancelReq = ord.modificationRequests?.find(r => r.requestType === 'CANCELLATION' && r.status === 'PENDING') || (ord.cancellationStatus === 'PENDING');
                    const biltyPhoto = ord.factoryPhotos?.find(p => p.stage === 'BILTY');

                    return (
                      <div key={ord.id} id={`order-card-${ord.id}`} data-order-id={ord.masterOrderId || ord.id} className={`p-2.5 sm:p-4 rounded-2xl border shadow-2xs space-y-2.5 sm:space-y-3 relative overflow-hidden ${getAlternatingOrderCardClass(orderIndex, isOrderCancelled(ord))}`}>
                        {isOrderCancelled(ord) && <div className="absolute top-3 right-3 z-10 rotate-[-10deg] border-2 border-rose-600 bg-rose-50/95 px-2 py-1 rounded-lg text-[10px] font-black tracking-wider text-rose-800 pointer-events-none">CANCELLED</div>}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`font-mono font-bold text-sm text-slate-900 bg-slate-100 px-2 py-0.5 rounded ${isOrderCancelled(ord) ? 'cancelled-order-id' : ''}`}>
                              Order #{ord.id}
                            </span>
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getOrderStatusPresentation(ord).className}`}>
                              {getOrderStatusPresentation(ord).label}
                            </span>
                            {pendingCancelReq && (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 animate-pulse">
                                Cancellation Requested
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400">
                            Placed: {ord.date} {ord.time}
                          </div>
                        </div>

                        {/* Items */}
                        <div data-theme-surface-level="3" className="bg-slate-50 rounded-xl p-2 sm:p-3 text-xs space-y-1.5 border border-slate-200">
                          {ord.items.map((it, idx) => (
                            <div key={idx} className="flex justify-between text-slate-700">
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
                                      {it.variant && ` [${it.variant}]`}
                                    </>
                                  );
                                })()}
                              </span>
                              <span className="font-bold text-slate-900">Qty: {it.quantity}{it.unit ? ` ${it.unit}` : ''}</span>
                            </div>
                          ))}
                        </div>

                        {ord.notes && (
                          <p className="text-xs text-slate-500 italic">Notes: "{ord.notes}"</p>
                        )}

                        {/* Factory Manufacturing & Dispatch Pipeline */}
                        <div data-theme-surface-level="3" className="bg-slate-50 p-2 sm:p-3.5 rounded-xl border border-slate-200/90 space-y-2.5 sm:space-y-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800 flex items-center gap-1.5">
                              <Package className="w-3.5 h-3.5 text-amber-600" />
                              Manufacturing & Delivery Pipeline:
                            </span>
                            <span className={`font-bold uppercase text-[10px] tracking-wide border px-2 py-0.5 rounded-md ${isCancelledOrRejected ? 'text-rose-800 bg-rose-100 border-rose-200' : 'text-amber-800 bg-amber-100 border-amber-200/70'}`}>
                              {isCancelledOrRejected && !isOrderCancelled(ord) ? 'REJECTED' : getOrderStatusPresentation(ord).label}
                            </span>
                          </div>

                          {/* 5-Step Visual Stepper */}
                          {(() => {
                            const stage = ord.factoryStage || 'new_order';
                            const status = String(ord.orderStatus || 'pending').toUpperCase();
                            const isOrderComplete = status === 'COMPLETED' || String(stage).toUpperCase() === 'COMPLETED';
                            let activeStep = 0; // 0: Placed
                            if (isOrderComplete) activeStep = 4;
                            else if (status === 'DISPATCHED' || stage === 'dispatch' || stage === 'parcel_packed' || stage === 'packed') activeStep = 4;
                            else if (stage === 'qc' || stage === 'qc_inspection' || stage === 'packing') activeStep = 3;
                            else if (stage === 'in_production' || stage === 'material_skd' || stage === 'material_requested') activeStep = 2;
                            else if (ord.piStatus === 'PI_APPROVED' || ord.piStatus === 'PI_NOT_REQUIRED' || stage === 'order_confirmed') activeStep = 1;

                            const stepLabels = [
                              { title: 'Placed', desc: 'Received' },
                              { title: 'Confirmed', desc: ord.piRequired ? 'PI Verified' : 'Confirmed' },
                              { title: 'Production', desc: 'In Assembly' },
                              { title: 'QC & Pack', desc: 'Inspection' },
                              { title: 'Dispatched', desc: ord.lrNumber ? `LR #${ord.lrNumber}` : (ord.isLocalDelivery ? 'Local Delivery' : (ord.transporterName ? ord.transporterName : 'Dispatched')) }
                            ];

                            return (
                              <div className="py-1.5">
                                <div className="grid grid-cols-5 gap-0 relative">
                                  {stepLabels.map((st, sIdx) => {
                                    const isDone = !isCancelledOrRejected && (isOrderComplete || sIdx < activeStep);
                                    const isCurrent = !isCancelledOrRejected && !isOrderComplete && sIdx === activeStep;
                                    const stageState = isCancelledOrRejected
                                      ? 'cancelled'
                                      : isDone
                                      ? 'completed'
                                      : isCurrent
                                      ? 'active'
                                      : 'pending';
                                    const lineState = isCancelledOrRejected
                                      ? 'cancelled'
                                      : isDone
                                      ? 'completed'
                                      : 'pending';
                                    return (
                                      <div key={sIdx} className="relative flex flex-col items-center text-center min-w-0 px-0.5">
                                        {sIdx < stepLabels.length - 1 && (
                                          <div
                                            data-timeline-stage={lineState}
                                            data-timeline-part="line"
                                            className={`absolute top-3.5 left-1/2 w-full h-[3px] -translate-y-1/2 z-0 ${
                                              lineState === 'cancelled'
                                                ? 'bg-rose-600'
                                                : lineState === 'completed'
                                                ? 'bg-[#2fb36c]'
                                                : 'bg-[#7a7a7a]'
                                            }`}
                                          />
                                        )}
                                        <div
                                          data-timeline-stage={stageState}
                                          data-timeline-part="circle"
                                          className={`relative z-10 w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${
                                            stageState === 'cancelled'
                                              ? 'bg-rose-600 text-white'
                                              : stageState === 'completed'
                                              ? 'bg-[#2fb36c] text-white'
                                              : stageState === 'active'
                                              ? 'bg-[#2fb36c] text-white timeline-stage-active-pulse'
                                              : 'bg-[#7a7a7a] text-white'
                                          }`}
                                        >
                                          {stageState === 'cancelled' ? (
                                            <X className="w-3.5 h-3.5 stroke-[3] text-white" />
                                          ) : stageState === 'completed' || stageState === 'active' ? (
                                            <Check className="w-3.5 h-3.5 stroke-[3] text-white" />
                                          ) : (
                                            <X className="w-3.5 h-3.5 stroke-[3] text-white" />
                                          )}
                                        </div>
                                        <span
                                          data-timeline-stage={stageState}
                                          data-timeline-part="label"
                                          className={`text-[clamp(8.5px,2.35vw,11px)] mt-1.5 font-bold whitespace-nowrap tracking-tight leading-tight max-w-full ${
                                            stageState === 'cancelled'
                                              ? 'text-rose-700 line-through decoration-rose-600'
                                              : stageState === 'completed' || stageState === 'active'
                                              ? 'text-emerald-700'
                                              : 'text-slate-500'
                                          }`}
                                        >
                                          {st.title}
                                        </span>
                                        <span className="text-[9px] text-slate-400 hidden sm:block whitespace-normal break-words leading-tight max-w-full">
                                          {st.desc}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })()}

                          {/* Attached Verified Operations & Delivery Photos */}
                          <div className="pt-2 border-t border-slate-200">
                            <OrderStagePhotosGrid 
                              order={ord} 
                              variant="compact" 
                              showTitle={true} 
                            />
                          </div>
                        </div>

                        {/* Approved PI & Accounting Terms (if available) */}
                        {approvedPi && (
                          <div className="p-3 bg-blue-50/60 border border-blue-200 rounded-xl text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-blue-950 flex items-center gap-1.5">
                                <FileText className="w-3.5 h-3.5 text-blue-600" />
                                Approved Proforma Invoice (PI Revision #{approvedPi.revisionNumber}):
                              </span>
                              <button
                                type="button"
                                onClick={() => openDocumentViewer({
                                  url: approvedPi.piFileUrl,
                                  title: `Approved Proforma Invoice Rev #${approvedPi.revisionNumber}`,
                                  orderId: ord.id,
                                  customerName: currentUser?.fullName || currentUser?.shopName || ord.customerName,
                                  documentType: 'PI'
                                })}
                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer"
                              >
                                <span>View PI Document</span>
                                <ExternalLink className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Billing & Invoice Details */}
                        {ord.deliveryParts && ord.deliveryParts.length > 0 ? (
                          <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs space-y-1.5">
                            <span className="font-bold text-indigo-950 block">Commercial Invoices ({ord.deliveryParts.length} Deliveries):</span>
                            <div className="space-y-1">
                              {ord.deliveryParts.map((dp, pIdx) => (
                                <div key={pIdx} className="flex justify-between items-center bg-white p-2 rounded border border-indigo-100">
                                  <span>Part #{dp.partNumber}: Inv <strong>#{dp.invoiceNumber}</strong> (Qty {dp.quantity})</span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-900">₹{dp.invoiceAmount?.toLocaleString('en-IN')}</span>
                                    {dp.invoicePdfUrl && (
                                      <button
                                        type="button"
                                        onClick={() => openDocumentViewer({
                                          url: dp.invoicePdfUrl,
                                          title: `Tax Invoice #${dp.invoiceNumber}`,
                                          orderNumber: ord.id,
                                          customerName: ord.shopName,
                                          documentType: 'INVOICE'
                                        })}
                                        className="px-2 py-0.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold rounded text-[11px] flex items-center gap-1 cursor-pointer transition-colors border border-indigo-200"
                                      >
                                        <Eye className="w-3 h-3 text-indigo-600" />
                                        <span>View Invoice</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : ord.invoiceNumber ? (
                          <div className="p-3 bg-indigo-50/60 border border-indigo-200 rounded-xl text-xs flex items-center justify-between">
                            <span>Commercial Invoice: <strong>#{ord.invoiceNumber}</strong> (₹{ord.invoiceAmount?.toLocaleString('en-IN')})</span>
                            {ord.invoicePdfUrl && (
                              <button
                                type="button"
                                onClick={() => openDocumentViewer({
                                  url: ord.invoicePdfUrl,
                                  title: `Tax Invoice #${ord.invoiceNumber}`,
                                  orderNumber: ord.id,
                                  customerName: ord.shopName,
                                  documentType: 'INVOICE'
                                })}
                                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg flex items-center gap-1 shadow-2xs cursor-pointer transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View Invoice PDF</span>
                              </button>
                            )}
                          </div>
                        ) : null}

                        {/* Order Actions (Cancel Request) */}
                        <div className="flex justify-end pt-1">
                          {!isOrderCancelled(ord) && ord.orderStatus !== 'dispatched' && ord.orderStatus !== 'completed' && !pendingCancelReq && (
                            <button
                              type="button"
                              data-theme-button="cancel"
                              onClick={() => {
                                setCancelOrderId(ord.id);
                                setCancelReason('');
                              }}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Request Order Cancellation
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Cancellation Request Modal */}
              {cancelOrderId && (
                <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-2 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
                  <div data-theme-surface-level="2" className="bg-white rounded-2xl max-w-md w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain my-auto sm:my-0 p-5 space-y-4 border border-slate-200 shadow-2xl">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <h4 className="font-bold text-slate-900 text-sm">
                        Request Order Cancellation (Order #{cancelOrderId})
                      </h4>
                      <button
                        type="button"
                        data-theme-button="close"
                        onClick={() => setCancelOrderId(null)}
                        className="p-1.5 rounded-lg"
                        aria-label="Close"
                      >
                        ✕
                      </button>
                    </div>

                    <form onSubmit={handleRequestCancellation} className="space-y-3 text-xs">
                      <p className="text-slate-600">
                        Please specify the reason for cancelling this order. This request will be forwarded to the Main Administrator for authorization.
                      </p>
                      <div>
                        <label className="font-semibold text-slate-700 block mb-1">
                          Cancellation Reason *
                        </label>
                        <textarea
                          required
                          rows={3}
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="e.g., Client cancelled site work / Quantity specification altered / Placed by mistake"
                          className="w-full px-3 py-2 border border-slate-300 rounded-xl outline-none text-slate-800 focus:border-amber-500"
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setCancelOrderId(null)}
                          className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl"
                        >
                          Keep Order
                        </button>
                        <button
                          type="submit"
                          disabled={cancelSubmitting}
                          className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
                        >
                          {cancelSubmitting ? 'Submitting...' : 'Submit Cancellation Request'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && <InlineLoadMoreButton hasMore={hasMoreOrders} loading={loadingOlderOrders} onClick={() => { void loadOlderOrders(); }} label="Load more orders" loadingLabel="Loading orders…" />}

          {/* TAB 3: NEW QUICK ORDER */}
          {activeTab === 'new_order' && (
            <div className="max-w-xl mx-auto space-y-4">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Submit Quick Order Request</h3>
              </div>

              {/* Inactive Sales Representative Notice */}
              {isOrderingBlockedDueToRep && (
                <div className="p-4 bg-amber-500/10 border border-amber-500/40 text-amber-950 rounded-2xl flex items-start gap-3 text-xs font-semibold animate-in fade-in">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-extrabold text-amber-900 block text-sm">⚠️ Ordering Temporarily Paused</span>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Your shop is assigned to Sales Representative <strong>{assignedRep?.name || 'Representative'}</strong>, whose account is currently inactive. You can continue viewing catalog products, but order placement is held. Please contact our central factory administration to reactivate ordering privileges.
                    </p>
                    <a
                      href={`https://wa.me/${String(settings.whatsappNumber || '').replace(/[^0-9]/g, '')}?text=${encodeURIComponent(`Hello Admin, my assigned sales representative (${assignedRep?.name || 'Representative'}) is inactive. Please assist with reassigning my shop account (${currentUser?.shopName || 'Shop'}).`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-lg mt-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Contact Factory Admin on WhatsApp</span>
                    </a>
                  </div>
                </div>
              )}

              {orderSuccess && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl space-y-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-bold text-xs">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                    <span>Order Request Successfully Submitted to {assignedRep?.name || currentUser.assignedSalesRepName}!</span>
                  </div>
                  <p className="text-xs text-emerald-700">
                    Your order is submitted. Open the share menu below to choose an app and share the order details.
                  </p>
                  <a
                    href={orderSuccess}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg shadow"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Share Order</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              <form onSubmit={handleCreateOrder} className="space-y-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Select Product Model *
                  </label>
                  <select
                    disabled={isOrderingBlockedDueToRep}
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none bg-white text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                  >
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        Model {p.modelNumber} - {p.name} ({p.wattage || p.categoryName})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Required Quantity *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    required
                    disabled={isOrderingBlockedDueToRep}
                    placeholder="Enter whole number quantity (e.g. 50)"
                    value={orderQuantity}
                    onKeyDown={blockNonIntegerQuantityKeys}
                    onChange={(e) => setOrderQuantity(sanitizeIntegerQuantityInput(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">
                    Specifications & Project Notes (Optional)
                  </label>
                  <textarea
                    rows={3}
                    disabled={isOrderingBlockedDueToRep}
                    placeholder="Specify preferred CCT (3000K/4000K/6500K), driver type (HPF/LPF), or delivery timeline..."
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg outline-none text-sm disabled:bg-slate-100 disabled:cursor-not-allowed"
                  />
                </div>

                <WhatsAppToggleCheckbox
                  checked={sendWhatsapp}
                  onChange={setSendWhatsapp}
                  label="Send WhatsApp Notification"
                />

                <button
                  type="submit"
                  disabled={isOrderingBlockedDueToRep || orderSubmitting}
                  className={`w-full py-2.5 font-bold rounded-lg shadow transition-all flex items-center justify-center gap-2 text-sm ${
                    isOrderingBlockedDueToRep
                      ? 'bg-slate-200 text-slate-500 cursor-not-allowed border border-slate-300'
                      : 'bg-amber-500 hover:bg-amber-600 text-slate-950 cursor-pointer'
                  }`}
                >
                  {isOrderingBlockedDueToRep ? (
                    <>
                      <Lock className="w-4 h-4 text-slate-500" />
                      <span>Ordering Paused (Rep Inactive)</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>{orderSubmitting ? 'Routing Order...' : 'Submit Commercial Order Request'}</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* TAB 4: SHOP PROFILE */}
          {activeTab === 'profile' && (
            <div className="max-w-2xl mx-auto space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Shop & Contact Profile</h3>
                </div>
                {!isEditingProfile ? (
                  <button
                    onClick={() => setIsEditingProfile(true)}
                    className="px-3.5 py-1.5 bg-slate-900 text-amber-400 hover:bg-slate-800 text-xs font-bold rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                ) : (
                  <button
                    onClick={() => setIsEditingProfile(false)}
                    className="px-3 py-1.5 border border-slate-300 text-slate-600 hover:bg-slate-50 text-xs font-semibold rounded-lg"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {profileSuccess && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <form onSubmit={handleProfileSave} className="space-y-4 text-xs">
                {isEditingProfile ? (
                  <PhotoUploadInput
                    label="Shop Logo / Profile Photo"
                    subLabel="Upload store logo or profile photo (Optional)"
                    value={profileForm.photoUrl}
                    onChange={(url) => setProfileForm({ ...profileForm, photoUrl: url })}
                  />
                ) : (
                  <div className="flex items-center gap-3.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                    <UserAvatar
                      src={currentUser.photoUrl || currentUser.shopLogoUrl}
                      name={currentUser.shopName}
                      size="lg"
                      status={currentUser.status}
                      className="shrink-0"
                    />
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">{currentUser.shopName}</h4>
                      <p className="text-xs text-slate-500">Contact: {currentUser.fullName}</p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Full Name</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.fullName}
                      onChange={(e) => setProfileForm({ ...profileForm, fullName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Shop / Business Name</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.shopName}
                      onChange={(e) => setProfileForm({ ...profileForm, shopName: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Registered Mobile Number</label>
                    <input
                      type="text"
                      disabled
                      value={`+91 ${currentUser.mobile} (Permanent ID)`}
                      className="w-full px-3 py-1.5 border border-slate-200 rounded-lg bg-slate-100 text-slate-500 font-mono text-xs cursor-not-allowed"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Email Address</label>
                    <input
                      type="email"
                      disabled={!isEditingProfile}
                      value={profileForm.email}
                      onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 block mb-1">Complete Address</label>
                  <input
                    type="text"
                    disabled={!isEditingProfile}
                    value={profileForm.address}
                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                    className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Area</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.area}
                      onChange={(e) => setProfileForm({ ...profileForm, area: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">City</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.city}
                      onChange={(e) => setProfileForm({ ...profileForm, city: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">State</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.state}
                      onChange={(e) => setProfileForm({ ...profileForm, state: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Pincode</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.pincode}
                      onChange={(e) => setProfileForm({ ...profileForm, pincode: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">GST Number</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.gstNumber}
                      onChange={(e) => setProfileForm({ ...profileForm, gstNumber: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none uppercase font-mono disabled:bg-slate-50 text-sm"
                    />
                  </div>

                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Business Type</label>
                    <input
                      type="text"
                      disabled={!isEditingProfile}
                      value={profileForm.businessType}
                      onChange={(e) => setProfileForm({ ...profileForm, businessType: e.target.value })}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg outline-none disabled:bg-slate-50 text-sm"
                    />
                  </div>
                </div>

                {isEditingProfile && (
                  <button
                    type="submit"
                    className="py-2.5 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow transition-all cursor-pointer flex items-center gap-2 text-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>Save Profile Changes</span>
                  </button>
                )}
              </form>
            </div>
          )}

          {/* TAB 5: CHANGE PASSWORD */}
          {activeTab === 'password' && (
            <div className="max-w-xl mx-auto space-y-5">
              <div className="border-b border-slate-100 pb-3">
                <h3 className="font-bold text-slate-900 text-base flex items-center gap-2">
                  <Key className="w-5 h-5 text-amber-500" />
                  <span>Change Account Password</span>
                </h3>
              </div>

              {/* User Account Info Chip */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Registered Login ID</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">{currentUser.mobile}</span>
                  {currentUser.username && (
                    <span className="text-xs text-slate-500 ml-2">({currentUser.username})</span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-[10px] uppercase font-bold text-slate-400 block">Business Account</span>
                  <span className="font-semibold text-slate-800">{currentUser.shopName}</span>
                </div>
              </div>

              {passSuccess && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2.5 animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{passSuccess}</span>
                </div>
              )}

              {passError && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-start gap-2.5 animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{passError}</span>
                </div>
              )}

              <form onSubmit={handleChangePassword} className="space-y-4 text-xs" autoComplete="off">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Current Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showOldPass ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      placeholder="Enter your current password"
                      value={oldPassword}
                      onChange={(e) => setOldPassword(e.target.value)}
                      className="w-full px-3 py-2.5 pr-10 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOldPass(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showOldPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    New Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPass ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Minimum 4 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2.5 pr-10 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPass(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPass ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      placeholder="Re-enter your new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2.5 pr-10 border border-slate-300 rounded-xl outline-none focus:border-amber-500 text-xs font-medium"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPass(p => !p)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      {showConfirmPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={passLoading}
                    className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center justify-center gap-2 text-xs disabled:opacity-50"
                  >
                    <Lock className="w-4 h-4" />
                    <span>{passLoading ? 'Updating Password...' : 'Update Password'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}

        </div>

        <NotificationCenter />
      </div>
    </div>
  );
};

