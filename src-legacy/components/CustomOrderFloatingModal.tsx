import React, { useState, useEffect, useRef } from 'react';
import { IndiaLocationFields } from './common/IndiaLocationFields';
import type { ItemTaxPercentage } from '../utils/orderItemTax';
import { useOrderSupplyTypes } from '../utils/useOrderSupplyTypes';
import OrderItemSuggestionInput from './common/OrderItemSuggestionInput';
import { getDefaultOrderUnit } from '../utils/orderItemUnits';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { useWishlist } from '../context/WishlistContext';
import { Customer, SalesRepresentative, Product } from '../types';
import { 
  PackagePlus, 
  X, 
  Send, 
  CheckCircle2, 
  AlertCircle, 
  User, 
  Store, 
  Search, 
  Plus, 
  Trash2, 
  Save, 
  ShoppingCart, 
  AlertTriangle, 
  Lock, 
  Factory,
  Copy,
  FileText,
  MessageSquare,
  ArrowRight
} from 'lucide-react';
import {
  formatUniversalItemLine,
  normalizeSupplyType,
  normalizeShortUnit,
  ORDER_SUPPLY_TYPES,
  SUPPLY_TYPES,
  SupplyType,
  tryNormalizeSupplyType,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys
} from '../utils/universalOrderItemUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { GenerateHerePIFlow, type GenerateHerePiTarget } from './dashboard/GenerateHerePIFlow';

const getWhatsAppMessageFromUrl = (url: string | null): string => {
  if (!url) return '';
  try {
    const shareUrl = new URL(url, window.location.href);
    return shareUrl.searchParams.get('text') || shareUrl.searchParams.get('body') || '';
  } catch {
    return '';
  }
};

const WhatsAppBrandIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
    <path d="M20.52 3.48A11.82 11.82 0 0 0 12.07 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L.06 24l6.34-1.66a11.9 11.9 0 0 0 5.66 1.44h.01c6.56 0 11.9-5.34 11.9-11.9a11.82 11.82 0 0 0-3.45-8.4ZM12.07 21.8h-.01a9.88 9.88 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.87 9.87 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.89-9.89a9.83 9.83 0 0 1 6.99 2.9 9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.89-9.88 9.89Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.23-.65.08-.3-.15-1.25-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51l-.57-.01c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.06 2.88 1.21 3.08c.15.2 2.09 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.42-.07-.12-.27-.2-.57-.35Z" />
  </svg>
);

export interface OrderLineItem {
  id: string;
  supplyType: SupplyType | '';
  description: string;
  quantity: string;
  unit: string;
  quotedPrice?: string;
  taxPercentage?: ItemTaxPercentage | null;
}

export const CustomOrderFloatingModal: React.FC = () => {
  const orderSupplyTypes = useOrderSupplyTypes();
  const { 
    currentUser, 
    salesRepUser, 
    memberUser,
    memberRole,
    role, 
    isAuthenticated, 
    isCustomerAuthenticated,
    isRepAuthenticated,
    isMemberAuthenticated,
    assignedRep,
    openAuthModal,
    isOrderingBlockedDueToRep
  } = useCustomerAuth();
  const { isAdminAuthenticated, adminUser } = useCatalogue();
  const { addMultipleToWishlist, wishlist } = useWishlist();

  const effectiveSalesRepUser: SalesRepresentative | null = salesRepUser || (
    memberUser && (memberRole === 'SALES_REPRESENTATIVE' || (memberUser as any).role === 'SALES_REPRESENTATIVE')
      ? {
          id: memberUser.id,
          employeeId: memberUser.memberId,
          name: memberUser.name,
          mobile: memberUser.mobile || '',
          whatsappNumber: memberUser.mobile || '',
          email: memberUser.email || '',
          city: 'Surat',
          status: 'active',
          monthlyTarget: (memberUser as any).monthlyOrderTarget || (memberUser as any).monthlyTarget || 30,
          createdAt: memberUser.createdAt || new Date().toISOString(),
          canPlaceDirectFactoryOrder: memberUser.canPlaceDirectFactoryOrder,
          canPlaceCustomOrder: memberUser.canPlaceCustomOrder
        }
      : null
  );

  // Check role authorization
  const isCustomerLoggedIn = Boolean(currentUser || role === 'customer' || isCustomerAuthenticated);
  const isRepLoggedIn = Boolean(
    effectiveSalesRepUser || 
    role === 'sales_rep' || 
    memberRole === 'SALES_REPRESENTATIVE' || 
    isRepAuthenticated || 
    Boolean(localStorage.getItem('hoc_rep_user'))
  );
  const isAdminLoggedIn = Boolean(isAdminAuthenticated || adminUser || role === 'admin' || memberRole === 'MAIN_ADMIN' || Boolean(localStorage.getItem('hoc_admin_token')));
  const isAnyUserLoggedIn = isCustomerLoggedIn || isRepLoggedIn || isAdminLoggedIn || Boolean(isAuthenticated) || Boolean(isMemberAuthenticated);

  const [sendWhatsapp, setSendWhatsapp] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isCartMode, setIsCartMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const directOrderSubmitLockRef = useRef(false);
  const directOrderSubmissionRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const crmSubmitLockRef = useRef(false);
  const crmSubmissionRef = useRef<{ fingerprint: string; key: string } | null>(null);
  const [submittingAction, setSubmittingAction] = useState<'crm' | 'factory' | 'cart' | null>(null);
  const [showSlaPriorityPopup, setShowSlaPriorityPopup] = useState(false);
  const [whatsappShareUrl, setWhatsappShareUrl] = useState<string | null>(null);
  const [showWhatsAppSharePopup, setShowWhatsAppSharePopup] = useState(false);
  const preparedWhatsAppMessage = getWhatsAppMessageFromUrl(whatsappShareUrl);
  const [backgroundSubmissionMessage, setBackgroundSubmissionMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasMobileBottomNav, setHasMobileBottomNav] = useState(false);

  useEffect(() => {
    const syncBottomNav = () => setHasMobileBottomNav(Boolean(document.getElementById('mobile-bottom-nav')));
    syncBottomNav();
    const observer = new MutationObserver(syncBottomNav);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  useBodyScrollLock(isOpen || showSlaPriorityPopup || showWhatsAppSharePopup);

  // Helper to determine exact permission for staff / rep
  const [repPermissions, setRepPermissions] = useState<{ canPlaceDirectFactoryOrder: boolean; canPlaceCustomOrder: boolean }>({
    canPlaceDirectFactoryOrder: false,
    canPlaceCustomOrder: false
  });

  useEffect(() => {
    const token = localStorage.getItem('hoc_rep_token') || localStorage.getItem('hoc_member_token') || localStorage.getItem('hoc_admin_token') || '';
    const controller = new AbortController();
    setRepPermissions({ canPlaceCustomOrder: false, canPlaceDirectFactoryOrder: false });
    if (!token) return () => controller.abort();

    fetch('/api/members/me', {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}`, 'Cache-Control': 'no-cache' },
      signal: controller.signal
    })
      .then(async response => {
        if (!response.ok) throw new Error(`Permission lookup failed: ${response.status}`);
        const data = await response.json();
        if (!data || !data.success) throw new Error('Permission lookup returned no member record.');
        setRepPermissions({
          canPlaceCustomOrder: data.canPlaceCustomOrder === true,
          canPlaceDirectFactoryOrder: data.canPlaceDirectFactoryOrder === true
        });
      })
      .catch((error: any) => {
        if (error?.name !== 'AbortError') {
          setRepPermissions({ canPlaceCustomOrder: false, canPlaceDirectFactoryOrder: false });
        }
      });

    return () => controller.abort();
  }, [salesRepUser, memberUser]);

  const isStaffOrRep = isRepLoggedIn || isMemberAuthenticated || Boolean(memberUser);
  const canPlaceCustomOrder = isCustomerLoggedIn || isAdminLoggedIn || (isStaffOrRep && repPermissions.canPlaceCustomOrder === true);
  const canShowDirectFactoryOrder = isAdminLoggedIn || (isStaffOrRep && repPermissions.canPlaceDirectFactoryOrder === true);

  // Listen for open-custom-order-modal event from cart or other components
  useEffect(() => {
    const handleOpen = (e: any) => {
      const fromCart = e?.detail?.origin === 'cart';
      setIsCartMode(Boolean(fromCart));
      if (!isAnyUserLoggedIn) {
        openAuthModal?.('login');
      } else if (isStaffOrRep && !canPlaceCustomOrder && !canShowDirectFactoryOrder) {
        setIsOpen(false);
        setErrorMessage('Your account does not have permission to create custom or direct factory orders.');
      } else {
        setSelectedCustomerId('');
        setIsOpen(true);
      }
    };
    window.addEventListener('open-custom-order-modal', handleOpen);
    return () => {
      window.removeEventListener('open-custom-order-modal', handleOpen);
    };
  }, [isAnyUserLoggedIn, openAuthModal, isStaffOrRep, canPlaceCustomOrder, canShowDirectFactoryOrder]);

  // Order lines: optional reference-only quoted price, never used for calculations.
  const createDefaultRow = (id: string, supplyType: SupplyType | '' = ''): OrderLineItem => ({
    id,
    supplyType,
    description: '',
    quantity: '',
    unit: 'Pcs'
  });

  const initialRows: OrderLineItem[] = [
    createDefaultRow('1', ''),
    createDefaultRow('2', ''),
    createDefaultRow('3', '')
  ];

  const [orderRows, setOrderRows] = useState<OrderLineItem[]>(initialRows);
  const [showQuotedPrices, setShowQuotedPrices] = useState(false);
  const [shareInstructions, setShareInstructions] = useState('');
  const [deliveryTimeline, setDeliveryTimeline] = useState<number>(4);
  const [emergencyProduction, setEmergencyProduction] = useState<boolean>(false);

  // Rep / Admin client management
  const [clientType, setClientType] = useState<'existing' | 'unregistered'>('existing');
  const [customerList, setCustomerList] = useState<Customer[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [isSelectingCustomer, setIsSelectingCustomer] = useState(false);

  // Unregistered client details
  const [unregisteredName, setUnregisteredName] = useState('');
  const [unregisteredShop, setUnregisteredShop] = useState('');
  const [unregisteredMobile, setUnregisteredMobile] = useState('');
  const [unregisteredCity, setUnregisteredCity] = useState('');
  const [unregisteredState, setUnregisteredState] = useState('');
  const [unregisteredAddress, setUnregisteredAddress] = useState('');

  // Inquiry PI Checkbox & Instructions
  const [inquiryPiRequired, setInquiryPiRequired] = useState(false);
  const [generatePiHere, setGeneratePiHere] = useState(false);
  const [piFlowTarget, setPiFlowTarget] = useState<GenerateHerePiTarget | null>(null);
  const [inquiryPiInstructions, setInquiryPiInstructions] = useState('');

  // Sales Rep Selection (for Admin)
  const [salesReps, setSalesReps] = useState<SalesRepresentative[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<string>('');

  const orderDraftKey = `hoc_order_form_draft_v1:${memberUser?.id || currentUser?.id || salesRepUser?.id || adminUser?.id || role || 'anonymous'}`;
  const [orderDraftRestored, setOrderDraftRestored] = useState(false);

  // Preserve an unfinished order or inquiry across refreshes and short app switches.
  useEffect(() => {
    setOrderDraftRestored(false);
    try {
      const saved = JSON.parse(localStorage.getItem(orderDraftKey) || 'null');
      if (saved && Date.now() - Number(saved.savedAt || 0) < 24 * 60 * 60 * 1000) {
        if (Array.isArray(saved.orderRows)) setOrderRows(saved.orderRows);
        if (typeof saved.showQuotedPrices === 'boolean') setShowQuotedPrices(saved.showQuotedPrices);
        if (typeof saved.shareInstructions === 'string') setShareInstructions(saved.shareInstructions);
        if (Number.isFinite(saved.deliveryTimeline)) setDeliveryTimeline(saved.deliveryTimeline);
        if (typeof saved.emergencyProduction === 'boolean') setEmergencyProduction(saved.emergencyProduction);
        if (saved.clientType === 'existing' || saved.clientType === 'unregistered') setClientType(saved.clientType);
        if (typeof saved.selectedCustomerId === 'string') setSelectedCustomerId(saved.selectedCustomerId);
        if (typeof saved.unregisteredName === 'string') setUnregisteredName(saved.unregisteredName);
        if (typeof saved.unregisteredShop === 'string') setUnregisteredShop(saved.unregisteredShop);
        if (typeof saved.unregisteredMobile === 'string') setUnregisteredMobile(saved.unregisteredMobile);
        if (typeof saved.unregisteredCity === 'string') setUnregisteredCity(saved.unregisteredCity);
        if (typeof saved.unregisteredAddress === 'string') setUnregisteredAddress(saved.unregisteredAddress);
        if (typeof saved.inquiryPiRequired === 'boolean') setInquiryPiRequired(saved.inquiryPiRequired);
        if (typeof saved.generatePiHere === 'boolean') setGeneratePiHere(saved.generatePiHere);
        if (typeof saved.inquiryPiInstructions === 'string') setInquiryPiInstructions(saved.inquiryPiInstructions);
        if (typeof saved.selectedRepId === 'string') setSelectedRepId(saved.selectedRepId);
        if (saved.isOpen === true) setIsOpen(true);
      } else if (saved) {
        localStorage.removeItem(orderDraftKey);
      }
    } catch {
      localStorage.removeItem(orderDraftKey);
    } finally {
      setOrderDraftRestored(true);
    }
  }, [orderDraftKey]);

  useEffect(() => {
    if (!orderDraftRestored) return;
    const hasDraftContent = orderRows.some(row => row.supplyType || row.description.trim() || row.quantity.trim() || row.quotedPrice?.trim())
      || Boolean(selectedCustomerId || shareInstructions.trim() || unregisteredName.trim() || unregisteredShop.trim()
        || unregisteredMobile.trim() || unregisteredCity.trim() || unregisteredAddress.trim()
        || inquiryPiRequired || inquiryPiInstructions.trim() || emergencyProduction || showQuotedPrices);
    if (!isOpen || !hasDraftContent) {
      localStorage.removeItem(orderDraftKey);
      return;
    }
    try {
      localStorage.setItem(orderDraftKey, JSON.stringify({
        savedAt: Date.now(), isOpen, orderRows, showQuotedPrices, shareInstructions,
        deliveryTimeline, emergencyProduction, clientType, selectedCustomerId,
        unregisteredName, unregisteredShop, unregisteredMobile, unregisteredCity,
        unregisteredAddress, inquiryPiRequired, inquiryPiInstructions, selectedRepId
      }));
    } catch {
      // Storage may be unavailable or full; keep the live form usable.
    }
  }, [
    orderDraftRestored, orderDraftKey, isOpen, orderRows, showQuotedPrices,
    shareInstructions, deliveryTimeline, emergencyProduction, clientType,
    selectedCustomerId, unregisteredName, unregisteredShop, unregisteredMobile,
    unregisteredCity, unregisteredAddress, inquiryPiRequired, inquiryPiInstructions,
    selectedRepId
  ]);

  useEffect(() => {
    if (isOpen) {
      if (!isCustomerLoggedIn) {
        loadCrmData();
      }
    }
  }, [isOpen, isCustomerLoggedIn]);

  const loadCrmData = async () => {
    try {
      const custUrl = isRepLoggedIn && salesRepUser?.id 
        ? `/api/customers?salesRepId=${salesRepUser.id}` 
        : '/api/customers';
      const custRes = await fetch(custUrl);
      if (custRes.ok) {
        const custData = await custRes.json();
        if (Array.isArray(custData)) {
          setCustomerList(custData);
        }
      }

      if (isAdminLoggedIn) {
        const repRes = await fetch('/api/sales-reps?all=true');
        if (repRes.ok) {
          const repData = await repRes.json();
          if (Array.isArray(repData)) {
            setSalesReps(repData);
            if (repData.length > 0 && !selectedRepId) {
              setSelectedRepId(repData[0].id);
            }
          }
        }
      }
    } catch (err) {
      console.error('Error fetching CRM data:', err);
    }
  };

  const handleRowChange = (id: string, field: keyof OrderLineItem, value: any) => {
    setOrderRows(prev => prev.map(row => {
      if (row.id !== id) return row;
      if (field === 'supplyType') {
        const parsedType = tryNormalizeSupplyType(value);
        const supplyType: SupplyType | '' = parsedType && orderSupplyTypes.includes(parsedType) ? parsedType : '';
        // Descriptions and autocomplete entries are specific to the chosen supply type.
        return { ...row, supplyType, unit: getDefaultOrderUnit(supplyType, row.supplyType === supplyType ? row.description : ''), description: row.supplyType === supplyType ? row.description : '' };
      }
      if (field === 'quantity') {
        return { ...row, quantity: sanitizeIntegerQuantityInput(value) };
      }
      return { ...row, [field]: value };
    }));
  };

  const handleAddRow = () => {
    const newId = String(Date.now() + Math.random());
    setOrderRows(prev => [...prev, createDefaultRow(newId, '')]);
    return newId;
  };

  const focusOrderField = (rowId: string, field: 'supply' | 'description' | 'quantity' | 'unit') => {
    const row = Array.from(document.querySelectorAll<HTMLElement>('[data-order-row]'))
      .find(element => element.dataset.orderRow === rowId);
    row?.querySelector<HTMLElement>(`[data-order-field="${field}"]`)?.focus();
  };

  const focusOrderFieldNextFrame = (rowId: string, field: 'supply' | 'description' | 'quantity' | 'unit') => {
    window.requestAnimationFrame(() => focusOrderField(rowId, field));
  };

  const handleOrderLineEnter = (
    event: React.KeyboardEvent<HTMLElement>,
    rowId: string,
    nextField: 'supply' | 'description' | 'quantity' | 'unit'
  ) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    event.stopPropagation();
    focusOrderFieldNextFrame(rowId, nextField);
  };

  const handleRemoveRow = (id: string) => {
    if (orderRows.length <= 1) return;
    setOrderRows(prev => prev.filter(row => row.id !== id));
  };

  const rememberOrderSuggestions = async (rows: OrderLineItem[]) => {
    const items = rows
      .filter(row => row.description.trim().length >= 2)
      .map(row => ({ supplyType: row.supplyType || 'Finish', value: row.description.trim(), taxPercentage: row.taxPercentage }));
    if (!items.length) return;
    try {
      await fetch('/api/crm/order-item-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, source: 'order' })
      });
    } catch (error) {
      // The order is already saved; suggestion learning must not interrupt it.
      console.warn('Order was saved, but suggestion learning could not complete.', error);
    }
  };

  const resetForm = () => {
    try { localStorage.removeItem(orderDraftKey); } catch { /* storage may be unavailable */ }
    setOrderRows([
      createDefaultRow('1', ''),
      createDefaultRow('2', ''),
      createDefaultRow('3', '')
    ]);
    setShowQuotedPrices(false);
    setSelectedCustomerId('');
    setClientType('existing');
    setUnregisteredName('');
    setUnregisteredShop('');
    setUnregisteredMobile('');
    setUnregisteredCity('');
    setUnregisteredAddress('');
    setShareInstructions('');
    setDeliveryTimeline(4);
    setEmergencyProduction(false);
    setInquiryPiRequired(false);
    setInquiryPiInstructions('');
    setCustomerSearchQuery('');
    setIsSelectingCustomer(false);
    setShowSlaPriorityPopup(false);
    setWhatsappShareUrl(null);
    setBackgroundSubmissionMessage(null);
    setErrorMessage(null);
    setSendWhatsapp(false);
    setSelectedRepId('');
    setSubmittingAction(null);
  };

  const clearOrderForm = () => {
    if (loading) return;
    resetForm();
    setSelectedRepId(salesReps[0]?.id || '');
  };

  const handleClose = () => {
    setIsOpen(false);
    resetForm();
  };

  const closeOrderFormAndOpenShare = (url: string) => {
    setBackgroundSubmissionMessage(null);
    setIsOpen(false);
    setShowSlaPriorityPopup(false);
    resetForm();
    setWhatsappShareUrl(url);
    setShowWhatsAppSharePopup(true);
  };

  const copyPreparedWhatsAppMessage = async () => {
    if (!whatsappShareUrl) return;
    try {
      const message = getWhatsAppMessageFromUrl(whatsappShareUrl);
      if (!message) throw new Error('The prepared WhatsApp message is unavailable.');

      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
        await navigator.clipboard.writeText(message);
      } catch {
        const textarea = document.createElement('textarea');
        textarea.value = message;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('Could not copy the prepared message.');
      }

      setShowWhatsAppSharePopup(false);
      setWhatsappShareUrl(null);
      window.alert('WhatsApp message copied.');
    } catch (error: any) {
      window.alert(error?.message || 'Could not copy the WhatsApp message.');
    }
  };

  const selectedCustomer = customerList.find(c => c.id === selectedCustomerId);

  const filteredCustomers = customerList.filter(c => 
    c.shopName.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.fullName.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.city.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.mobile.includes(customerSearchQuery)
  );

  // Compile formatted multi-row order string according to Format B (Custom Items):
  // [#]. [Supply Type] [Item Name / Technical Specification] [Quantity][Unit]
  const getCompiledOrderLines = () => {
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    return validRows.map((row, index) => {
      const typeStr = row.supplyType || 'Finish';
      const supplyPrefix = `${typeStr} `;
      const desc = row.description.trim();
      const rawQty = parseInt(row.quantity.replace(/[^0-9]/g, ''), 10);
      const qty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
      const unit = normalizeShortUnit(row.unit);
      return `${index + 1}. ${supplyPrefix}${desc} ${qty}${unit}`;
    }).join('\n');
  };

  const validateInputs = () => {
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMessage('Please enter at least one order line with item name or specification details.');
      return false;
    }
    if (validRows.some(row => !row.supplyType || !orderSupplyTypes.includes(row.supplyType))) {
      setErrorMessage('Please choose a Supply Type for each item.');
      return false;
    }

    if (!isCartMode && (isRepLoggedIn || isAdminLoggedIn)) {
      if (clientType === 'unregistered') {
        const cleanDigits = unregisteredMobile.replace(/[^0-9]/g, '').slice(-10);
        if (!unregisteredName.trim()) {
          setErrorMessage('Please enter Contact Person Name.');
          return false;
        }
        if (cleanDigits.length !== 10) {
          setErrorMessage('Please enter a valid 10-digit mobile number.');
          return false;
        }
        if (!unregisteredState.trim() || !unregisteredCity.trim()) {
          setErrorMessage('Please select a State / Union Territory and District.');
          return false;
        }
      } else {
        if (!selectedCustomerId) {
          setErrorMessage(customerList.length > 0 ? 'Please select a registered customer from the list.' : 'No customer list is available. Choose Walk-in Client or try again after loading customers.');
          return false;
        }
      }
    }
    return true;
  };

  // 1. Submit Option A: Send to CRM Dashboard (New Inquiry)
  const handleSubmitToCrm = async (openWhatsApp = true) => {
    if (crmSubmitLockRef.current) return;
    crmSubmitLockRef.current = true;
    setErrorMessage(null);
    setWhatsappShareUrl(null);
    if (!validateInputs()) {
      crmSubmitLockRef.current = false;
      return;
    }

    setLoading(true);
    setSubmittingAction('crm');

    try {
      const validRows = orderRows.filter(r => r.description.trim().length > 0);
      if (validRows.some(row => row.taxPercentage == null || ![0, 5, 12, 18, 28].includes(Number(row.taxPercentage)))) {
        setErrorMessage('Select a tax percentage for each custom item before continuing.');
        crmSubmitLockRef.current = false;
        return;
      }
      const structuredItems = validRows.map((r, idx) => {
        const desc = r.description.trim();
        const rawQty = parseInt(r.quantity.replace(/[^0-9]/g, ''), 10);
        const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
        const unit = normalizeShortUnit(r.unit);
        const supplyType = r.supplyType || 'Finish';
        return {
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: true,
          itemType: supplyType,
          supplyType: supplyType,
          modelNumber: 'Custom',
          productName: desc,
          variant: `${supplyType} · ${desc}`,
          description: desc,
          quantity: parsedQty,
          unit: unit,
          taxPercentage: r.taxPercentage,
          quotedPrice: showQuotedPrices && r.quotedPrice?.trim() ? r.quotedPrice.trim() : undefined,
          status: 'active'
        };
      });
      const totalOrderQty = structuredItems.reduce((acc, it) => acc + it.quantity, 0);
      const compiledLines = getCompiledOrderLines();

      const payload: any = {
        orderItemsText: compiledLines,
        items: structuredItems,
        inquiryItems: structuredItems,
        quantity: totalOrderQty,
        creatorRole: isCustomerLoggedIn ? 'customer' : (isRepLoggedIn ? 'sales_rep' : 'admin'),
        creatorName: isCustomerLoggedIn 
          ? currentUser?.fullName 
          : (isRepLoggedIn ? salesRepUser?.name : (adminUser?.name || 'Administrator')),
        status: 'pending',
        shareInstructions: shareInstructions.trim() || undefined,
        inquiryPiRequired: inquiryPiRequired || generatePiHere,
        inquiryPiInstructions: inquiryPiRequired || generatePiHere ? inquiryPiInstructions.trim() : undefined,
        deliveryTimeline: Number(deliveryTimeline),
        emergencyProduction: Boolean(emergencyProduction)
      };

      if (isCustomerLoggedIn) {
        payload.customerId = currentUser?.id;
        payload.customerName = currentUser?.fullName;
        payload.customerShopName = currentUser?.shopName;
        payload.customerMobile = currentUser?.mobile;
        payload.city = currentUser?.city;
        payload.salesRepId = currentUser?.assignedSalesRepId;
      } else {
        if (clientType === 'existing' && selectedCustomer) {
          const assignedRep = salesReps.find(r => r.id === selectedCustomer.assignedSalesRepId);
          payload.salesRepId = selectedCustomer.assignedSalesRepId;
          payload.salesRepName = assignedRep?.name || selectedCustomer.assignedSalesRepName;
          payload.salesRepMobile = assignedRep?.mobile || selectedCustomer.assignedSalesRepMobile;
          payload.customerId = selectedCustomer.id;
          payload.customerName = selectedCustomer.fullName;
          payload.customerShopName = selectedCustomer.shopName;
          payload.customerMobile = selectedCustomer.mobile;
          payload.city = selectedCustomer.city;
          payload.isUnregistered = false;
        } else {
          payload.salesRepId = isRepLoggedIn ? effectiveSalesRepUser?.id : selectedRepId;
          payload.isUnregistered = true;
          payload.customerName = unregisteredName.trim();
          payload.customerShopName = unregisteredShop.trim();
          payload.customerMobile = unregisteredMobile.replace(/[^0-9]/g, '').slice(-10);
          payload.city = unregisteredCity.trim();
          payload.state = unregisteredState.trim();
          payload.address = unregisteredAddress.trim() || undefined;
        }
      }

      const payloadFingerprint = JSON.stringify({
        ...payload,
        items: structuredItems.map(({ id: _id, ...item }) => item),
        inquiryItems: structuredItems.map(({ id: _id, ...item }) => item)
      });
      if (!crmSubmissionRef.current || crmSubmissionRef.current.fingerprint !== payloadFingerprint) {
        const key = typeof window !== 'undefined' && window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : `crm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        crmSubmissionRef.current = { fingerprint: payloadFingerprint, key };
      }
      payload.clientSubmissionId = crmSubmissionRef.current.key;

      setBackgroundSubmissionMessage('Submitting inquiry in background…');
      setIsOpen(false);
      const res = await fetch('/api/crm/custom-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) {
        setBackgroundSubmissionMessage(null);
        setIsOpen(true);
        setErrorMessage(data.error || 'Failed to submit order. Please check inputs and try again.');
        setLoading(false);
        setSubmittingAction(null);
        return;
      }

      void rememberOrderSuggestions(validRows);

      if (generatePiHere && data.enquiry?.id) {
        setBackgroundSubmissionMessage(null);
        setIsOpen(false);
        setPiFlowTarget({
          kind: 'inquiry',
          id: String(data.enquiry.id),
          referenceId: String(data.enquiry.id),
          party: data.enquiry.customerShopName || data.enquiry.customerName || payload.customerShopName || payload.customerName || '',
          mobile: data.enquiry.customerMobile || data.enquiry.customerPhone || payload.customerMobile,
          customerCity: data.enquiry.city || payload.city || '',
          items: data.enquiry.inquiryItems || structuredItems
        });
        return;
      }

      if (openWhatsApp) {
        const enquiryId = data.enquiry?.id || data.id || 'Created';
        const rawTarget = isCustomerLoggedIn
          ? (data.assignedRep?.whatsappNumber || data.assignedRep?.mobile || '')
          : (payload.customerMobile || '');
        const digits = String(rawTarget).replace(/\D/g, '');
        const whatsappNumber = digits ? (digits.length > 10 ? digits : `91${digits}`) : '';
        const fallbackMessage = [
          `Inquiry #${enquiryId} from ${payload.customerShopName || payload.customerName || 'customer'}.`,
          compiledLines,
          shareInstructions.trim() ? `Instructions: ${shareInstructions.trim()}` : ''
        ].filter(Boolean).join('\n');
        const resolvedWhatsAppUrl = typeof data.whatsappUrl === 'string' && data.whatsappUrl.trim()
          ? data.whatsappUrl
          : `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(fallbackMessage)}`;
        closeOrderFormAndOpenShare(resolvedWhatsAppUrl);
      } else {
        setBackgroundSubmissionMessage(null);
        handleClose();
      }
    } catch (e: any) {
      console.error('Error submitting order to CRM:', e);
      setBackgroundSubmissionMessage(null);
      setIsOpen(true);
      setErrorMessage(e.message || 'Network error occurred while submitting order.');
    } finally {
      crmSubmitLockRef.current = false;
      setLoading(false);
      setSubmittingAction(null);
    }
  };

  // 2. Submit Option B: Place Direct Factory Order (Factory Head Dashboard)
  const handlePlaceDirectFactoryOrder = async () => {
    if (directOrderSubmitLockRef.current) return;
    directOrderSubmitLockRef.current = true;
    setErrorMessage(null);
    setWhatsappShareUrl(null);
    if (!validateInputs()) {
      directOrderSubmitLockRef.current = false;
      return;
    }

    setLoading(true);
    setSubmittingAction('factory');

    try {
      const validRows = orderRows.filter(r => r.description.trim().length > 0);
      const isUnreg = clientType === 'unregistered';
      const cleanDigits = unregisteredMobile.replace(/[^0-9]/g, '').slice(-10);

      const targetShop = isUnreg ? unregisteredShop.trim() : (selectedCustomer?.shopName || 'Trade Client');
      const targetName = isUnreg ? unregisteredName.trim() : (selectedCustomer?.fullName || targetShop);
      const targetMobile = isUnreg ? cleanDigits : (selectedCustomer?.mobile || '');
      const targetCity = isUnreg ? unregisteredCity.trim() : (selectedCustomer?.city || 'Surat');
      const targetState = isUnreg ? unregisteredState.trim() : (selectedCustomer?.state || '');
      const targetAddress = isUnreg ? (unregisteredAddress.trim() || '') : (selectedCustomer?.address || '');

      const existingCustomerRep = !isUnreg && selectedCustomer
        ? salesReps.find(r => r.id === selectedCustomer.assignedSalesRepId)
        : undefined;
      const repObj = isUnreg
        ? (isRepLoggedIn ? effectiveSalesRepUser : salesReps.find(r => r.id === selectedRepId))
        : (isRepLoggedIn ? effectiveSalesRepUser : existingCustomerRep);

      const orderItems = validRows.map(r => {
        const rawQty = parseInt(r.quantity.replace(/[^0-9]/g, ''), 10);
        const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
        const supplyType = r.supplyType || 'Finish';
        const desc = r.description.trim();
        return {
          productName: desc,
          modelNumber: 'Custom',
          customName: desc,
          variant: `${supplyType} · ${desc}`,
          description: desc,
          supplyType: supplyType,
          itemType: supplyType,
          isCustom: true,
          quantity: parsedQty,
          unit: normalizeShortUnit(r.unit),
          quotedPrice: showQuotedPrices && r.quotedPrice?.trim() ? r.quotedPrice.trim() : undefined,
          isRejected: false,
          status: 'active'
        };
      });

      const payload = {
        customerId: !isUnreg ? selectedCustomer?.id : undefined,
        customerName: targetName,
        customerShopName: targetShop,
        customerMobile: targetMobile,
        customerCity: targetCity,
        customerState: targetState,
        state: targetState,
        customerAddress: targetAddress,
        salesRepId: isUnreg ? repObj?.id : selectedCustomer?.assignedSalesRepId,
        salesRepName: isUnreg
          ? (repObj?.name || 'Sales Representative')
          : (repObj?.name || selectedCustomer?.assignedSalesRepName || 'Sales Representative'),
        salesRepMobile: isUnreg
          ? (repObj?.mobile || '')
          : (repObj?.mobile || selectedCustomer?.assignedSalesRepMobile || ''),
        items: orderItems,
        makePi: inquiryPiRequired || generatePiHere,
        piRequired: inquiryPiRequired || generatePiHere,
        piInstructions: inquiryPiRequired || generatePiHere ? inquiryPiInstructions.trim() : undefined,
        factoryInstructions: shareInstructions.trim() || undefined,
        shareInstructions: shareInstructions.trim() || undefined,
        notes: shareInstructions.trim() || undefined,
        readyStockQty: 0,
        deliveryTimeline: Number(deliveryTimeline),
        emergencyProduction: Boolean(emergencyProduction),
        createdBy: repObj?.name || adminUser?.name || 'Sales Representative',
        createdRole: isAdminLoggedIn ? 'admin' : 'sales_rep'
      };

      const payloadFingerprint = JSON.stringify(payload);
      if (!directOrderSubmissionRef.current || directOrderSubmissionRef.current.fingerprint !== payloadFingerprint) {
        const key = typeof window !== 'undefined' && window.crypto?.randomUUID
          ? window.crypto.randomUUID()
          : `order-${Date.now()}-${Math.random().toString(36).slice(2)}`;
        directOrderSubmissionRef.current = { fingerprint: payloadFingerprint, key };
      }
      const requestPayload = {
        ...payload,
        clientSubmissionId: directOrderSubmissionRef.current.key
      };

      setBackgroundSubmissionMessage('Placing order in background…');
      setIsOpen(false);
      const res = await fetch('/api/crm/direct-factory-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestPayload)
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setBackgroundSubmissionMessage(null);
        setIsOpen(true);
        setErrorMessage(data.error || 'Failed to place direct factory order.');
        setLoading(false);
        setSubmittingAction(null);
        return;
      }

      directOrderSubmissionRef.current = null;
      if (!data.idempotentReplay) {
        void rememberOrderSuggestions(validRows);
        window.dispatchEvent(new CustomEvent('order-created', { detail: data.order }));
      }

      if (generatePiHere && data.order?.id) {
        setBackgroundSubmissionMessage(null);
        setIsOpen(false);
        setPiFlowTarget({
          kind: 'order',
          id: String(data.order.id),
          referenceId: String(data.order.masterOrderId || data.order.id),
          party: data.order.customerShopName || data.order.customerName || targetShop,
          mobile: data.order.customerMobile || targetMobile,
          customerCity: data.order.customerCity || data.order.city || targetCity,
          items: data.order.items || orderItems
        });
        return;
      }

      const digits = targetMobile.replace(/\D/g, '');
      const whatsappNumber = digits ? (digits.length > 10 ? digits : `91${digits}`) : '';
      const orderId = data.order?.id || 'Created';
      const message = [
        `Direct Factory Order #${orderId}`,
        `Shop: ${targetShop}`,
        `Contact: ${targetName}`,
        ...orderItems.map(item => `${item.supplyType}: ${item.productName} — ${item.quantity} ${item.unit}${item.quotedPrice ? ` — ₹${item.quotedPrice}` : ''}`),
        shareInstructions.trim() ? `Instructions: ${shareInstructions.trim()}` : ''
      ].filter(Boolean).join('\n');
      const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}`;
      closeOrderFormAndOpenShare(whatsappUrl);
    } catch (e: any) {
      console.error('Error placing direct factory order:', e);
      setBackgroundSubmissionMessage(null);
      setIsOpen(true);
      setErrorMessage(e.message || 'Network error occurred while placing direct factory order.');
    } finally {
      directOrderSubmitLockRef.current = false;
      setLoading(false);
      setSubmittingAction(null);
    }
  };

  // 3. Add to Cart (Used when modal is opened from Cart / WishlistDrawer)
  const handleAddOrderToCart = () => {
    setErrorMessage(null);
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMessage('Please enter at least one order line with product or specification details.');
      return;
    }

    const existingCustomCount = wishlist.filter(w => w.id?.startsWith('custom-') || w.categoryId === 'custom-factory-order').length;

    const itemsToAdd = validRows.map((row, idx) => {
      const rawQty = parseInt(row.quantity.replace(/[^0-9]/g, ''), 10);
      const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
      const cleanUnit = normalizeShortUnit(row.unit);
      const desc = row.description.trim();
      const supplyType = row.supplyType || 'Finish';

      const rowItemNumber = existingCustomCount + idx + 1;
      const timestamp = Date.now();
      const uniqueSuffix = Math.random().toString(36).substring(2, 8);

      const customProduct: Product = {
        id: `custom-${timestamp}-${rowItemNumber}-${uniqueSuffix}`,
        modelNumber: 'Custom',
        name: desc,
        categoryId: 'custom-factory-order',
        categoryName: 'Custom Factory Order',
        shortDescription: `${supplyType} · ${desc}`,
        slug: `custom-${timestamp}-${rowItemNumber}-${uniqueSuffix}`,
        mainImage: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=500&auto=format&fit=crop&q=80',
        images: ['https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=500&auto=format&fit=crop&q=80'],
        description: desc,
        status: 'active',
        featured: false,
        displayOrder: rowItemNumber,
        wattage: '',
        specifications: [],
        hasFinishedLight: supplyType === 'Finish',
        hasSkdKit: supplyType === 'SKD',
        hasHousingOnly: supplyType === 'Housing',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      return {
        product: customProduct,
        options: {
          quantity: parsedQty,
          customUnit: cleanUnit,
          supplyMode: (supplyType === 'SKD' ? 'skd' : (supplyType === 'Housing' ? 'housing' : 'finished')) as 'finished' | 'skd' | 'housing',
          supplyPrefix: supplyType,
          configSummary: desc,
          formattedLine: `${supplyType} ${desc} ${parsedQty}${cleanUnit}`
        }
      };
    });

    addMultipleToWishlist(itemsToAdd);
    handleClose();
  };

  return (
    <>
      {backgroundSubmissionMessage && (
        <div role="status" aria-live="polite" className="fixed left-1/2 top-[calc(env(safe-area-inset-top)+1rem)] z-[100] -translate-x-1/2 rounded-xl border border-amber-200 bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xl">
          {backgroundSubmissionMessage}
        </div>
      )}
      {/* 1. SINGLE UNIFIED FLOATING ACTION BUTTON (BOTTOM RIGHT) */}
      {isAnyUserLoggedIn && (canPlaceCustomOrder || canShowDirectFactoryOrder) && (
        <div className={`fixed ${hasMobileBottomNav ? 'bottom-[calc(5rem+env(safe-area-inset-bottom))]' : 'bottom-3'} sm:bottom-6 right-2 sm:right-6 z-30 flex items-center group`}>
          <button
            onClick={() => {
              setIsCartMode(false);
              setSelectedCustomerId('');
              setIsOpen(true);
            }}
            data-theme-button="primary" data-theme-floating-order="true" className="flex w-[8rem] min-h-[3rem] flex-col justify-center gap-0.5 px-2 py-1 text-[11px] font-black text-center rounded-2xl shadow-lg hover:scale-[1.02] active:scale-98 transition-all duration-150 cursor-pointer border sm:w-auto sm:min-h-0 sm:flex-row sm:gap-2.5 sm:px-4 sm:py-2.5 sm:text-sm"
            aria-label="Custom Factory Order"
            id="btn-place-custom-order"
          >
            <div className="flex items-center justify-center gap-2 sm:hidden">
              {canPlaceCustomOrder && <PackagePlus className="w-4 h-4 shrink-0" />}
              {canShowDirectFactoryOrder && <Factory className="w-4 h-4 shrink-0" />}
              <span className="w-2 h-2 rounded-full bg-emerald-700 animate-pulse shrink-0" />
              <span className="text-[11px] leading-none font-extrabold">Place</span>
            </div>
            <span className="sm:hidden whitespace-nowrap text-[11px] leading-tight font-extrabold">
              {canPlaceCustomOrder && canShowDirectFactoryOrder ? 'Inquiry / Order' : canPlaceCustomOrder ? 'Inquiry' : 'Order'}
            </span>
            <div className="hidden sm:flex items-center gap-1 shrink-0">
              {canPlaceCustomOrder && <PackagePlus className="w-4 h-4" />}
              {canShowDirectFactoryOrder && <Factory className="w-3.5 h-3.5" />}
              <span className="w-2 h-2 rounded-full bg-emerald-700 animate-pulse shrink-0 ml-0.5" />
            </div>
            <span className="hidden sm:inline whitespace-nowrap tracking-tight font-extrabold text-xs">
              {canPlaceCustomOrder && canShowDirectFactoryOrder ? 'Place Order / Factory Order' : canPlaceCustomOrder ? 'Place Custom Order' : 'Place Direct Order'}
            </span>
          </button>
        </div>
      )}

      {/* 2. IDENTICAL FORM MODAL (ACCESSED BOTH FROM FLOATING BUTTON & CART DRAWER) */}
      {isOpen && (
        <div data-theme-overlay="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-1 sm:p-4 pt-14 sm:pt-4 bg-slate-950/85 backdrop-blur-md overscroll-contain overflow-y-auto animate-in fade-in duration-150">
          <div 
            data-theme-surface-level="2" className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-[calc(100vw-8px)] lg:w-[70vw] lg:max-w-[45rem] overflow-hidden border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[96vh] my-auto sm:my-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
            id="custom-order-modal"
          >
            {/* Modal Header */}
            <div data-theme-navigation className="px-3 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between border-b shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-400 text-slate-950 flex items-center justify-center font-black shadow-md shrink-0">
                  <PackagePlus className="w-4 h-4" />
                </div>
                <div>
                  <h3 data-theme-foreground="navigation" className="font-black text-sm sm:text-base tracking-tight">
                    {isCartMode 
                      ? 'Add Custom Factory Items to Cart' 
                      : (isRepLoggedIn || isAdminLoggedIn ? 'Factory Order & Inquiry Portal' : 'Place Custom Factory Order')}
                  </h3>
                </div>
              </div>
              <button 
                onClick={handleClose}
                data-theme-foreground="navigation" className="p-2 rounded-xl hover:bg-black/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-2.5 sm:p-4 overflow-y-auto overscroll-contain space-y-2.5 sm:space-y-3 flex-1">
              
              {/* Error Notification */}
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-300 text-red-900 rounded-2xl flex items-center gap-2.5 text-xs font-bold animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Inactive Sales Representative Ordering Freeze Notice */}
              {isOrderingBlockedDueToRep && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/40 text-amber-950 rounded-2xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-extrabold text-amber-900 block">Ordering Temporarily Paused</span>
                    <span className="text-[11px] text-slate-600 leading-relaxed block">
                      Your account is assigned to Sales Representative <strong>{assignedRep?.name || 'Representative'}</strong>, whose account is currently inactive. Order placement is temporarily held.
                    </span>
                  </div>
                </div>
              )}

              {/* SECTION A: CLIENT SELECTION (ONLY FOR REPS & ADMINS OUTSIDE CART) */}
              {!isCartMode && (isRepLoggedIn || isAdminLoggedIn) && (
                <div className={`grid grid-cols-1 ${isAdminLoggedIn && salesReps.length > 0 ? 'lg:grid-cols-2 lg:items-start' : ''} gap-2 pb-2 border-b border-slate-200`}>
                  <div className="lg:col-span-2">
                    <label className="block lg:hidden text-xs font-black text-slate-800 mb-1.5 uppercase tracking-wide">
                      Select Client Type
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setClientType('existing');
                          setIsSelectingCustomer(false);
                        }}
                        className={`px-2 py-1.5 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          clientType === 'existing'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Existing Customer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setClientType('unregistered')}
                        className={`px-2 py-1.5 rounded-lg border text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                          clientType === 'unregistered'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Walk-in Client</span>
                      </button>
                    </div>
                  </div>

                  {clientType === 'existing' ? (
                    <div className="space-y-2 lg:col-span-2 lg:col-start-1">
                      {selectedCustomer && !isSelectingCustomer ? (
                        <div className="p-3 bg-amber-50/70 border border-amber-300 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-start gap-1.5">
                              <Store className="mt-0.5 w-4 h-4 text-amber-700 shrink-0" />
                              <div className="min-w-0">
                                <h4 className="font-extrabold text-sm leading-tight text-slate-950 whitespace-normal break-words [overflow-wrap:anywhere]">
                                  {selectedCustomer.shopName}
                                </h4>
                                <span className="mt-1 inline-flex items-center gap-1.5 text-[10px] text-emerald-800 font-bold">
                                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-emerald-500" />
                                  Active Client
                                </span>
                              </div>
                            </div>
                            <div className="text-xs text-slate-600 mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                              <span><strong>Contact:</strong> {selectedCustomer.fullName}</span>
                              <span><strong>Mobile:</strong> +91 {selectedCustomer.mobile}</span>
                              {selectedCustomer.city && <span><strong>City:</strong> {selectedCustomer.city}</span>}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setIsSelectingCustomer(true)}
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0"
                          >
                            Change Customer
                          </button>
                        </div>
                      ) : (
                        <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl space-y-2">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800">
                              Search & Select Customer ({customerList.length})
                            </label>
                            {selectedCustomer && (
                              <button
                                type="button"
                                onClick={() => setIsSelectingCustomer(false)}
                                className="text-[11px] font-bold text-amber-800 hover:underline"
                              >
                                Keep Current
                              </button>
                            )}
                          </div>
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                            <input
                              type="text"
                              placeholder="Search shop name, contact or mobile..."
                              value={customerSearchQuery}
                              onChange={(e) => setCustomerSearchQuery(e.target.value)}
                              className="w-full min-h-9 pl-9 pr-3 py-2 bg-white text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-amber-500"
                              autoFocus
                            />
                          </div>
                          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                            {filteredCustomers.length === 0 ? (
                              <div className="text-center py-3 text-xs text-slate-400">
                                No registered customers match "{customerSearchQuery}"
                              </div>
                            ) : (
                              filteredCustomers.map(cust => (
                                <div
                                  key={cust.id}
                                  onClick={() => {
                                    setSelectedCustomerId(cust.id);
                                    setIsSelectingCustomer(false);
                                  }}
                                  className={`p-2 rounded-xl border flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                    cust.id === selectedCustomerId
                                      ? 'bg-amber-100 border-amber-400 text-slate-950 font-bold'
                                      : 'bg-white hover:bg-amber-50/50 border-slate-200 text-slate-800'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="font-bold truncate">{cust.shopName}</div>
                                    <div className="text-[11px] text-slate-500">
                                      {cust.fullName} • +91 {cust.mobile} {cust.city ? `• ${cust.city}` : ''}
                                    </div>
                                  </div>
                                  <span className="text-[11px] font-bold text-amber-700">Select</span>
                                </div>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div data-theme-walkin-client className="p-2 sm:p-2.5 bg-amber-50/60 border border-amber-200 rounded-xl space-y-1.5 lg:col-span-2 lg:col-start-1">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-2 gap-y-1.5 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Shop / Business Name <span className="text-slate-400 font-normal text-[11px]">(Optional)</span>
                          </label>
                          <input
                            type="text"
                            value={unregisteredShop}
                            onChange={(e) => setUnregisteredShop(e.target.value)}
                            placeholder="Optional business name"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Contact Person Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={unregisteredName}
                            onChange={(e) => setUnregisteredName(e.target.value)}
                            placeholder=""
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Mobile Number (10 digits) <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="tel"
                            maxLength={10}
                            value={unregisteredMobile}
                            onChange={(e) => setUnregisteredMobile(e.target.value.replace(/[^0-9]/g, ''))}
                            placeholder=""
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                        <IndiaLocationFields
                          state={unregisteredState}
                          district={unregisteredCity}
                          onStateChange={setUnregisteredState}
                          onDistrictChange={setUnregisteredCity}
                          stateLabel="State / UT *"
                          districtLabel="District *"
                          stateClassName="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-amber-500"
                          districtClassName="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs focus:ring-1 focus:ring-amber-500"
                          preserveLegacyDistrict={false}
                        />
                      </div>
                    </div>
                  )}

                  {/* Admin Rep Assignment */}
                  {clientType === 'unregistered' && isAdminLoggedIn && salesReps.length > 0 && (
                    <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1 lg:col-span-2 lg:col-start-1">
                      <label className="font-bold text-slate-800">Assign to Sales Representative</label>
                      <select
                        value={selectedRepId}
                        onChange={(e) => setSelectedRepId(e.target.value)}
                        className="w-full px-2 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900"
                      >
                        {salesReps.map(r => (
                          <option key={r.id} value={r.id}>
                            {r.name} ({r.employeeId}) - {r.mobile} [{r.city}]
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION B: UNIFIED ORDER LINES TABLE */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                    Order Lines & Item Specifications <span className="text-red-500">*</span>
                  </label>
                  {!isCartMode && (isRepLoggedIn || isAdminLoggedIn) && (
                    <label className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={showQuotedPrices}
                        onChange={(e) => setShowQuotedPrices(e.target.checked)}
                        className="h-4 w-4 accent-indigo-600"
                      />
                      Price
                    </label>
                  )}
                </div>

                {/* Table Header */}
                <div className="hidden sm:flex items-center gap-1.5 px-2 text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                  <div className="w-8 shrink-0 text-center">#</div>
                  <div className="w-32 shrink-0">Supply Type</div>
                  <div className="flex-1 min-w-0 whitespace-nowrap">Item Name / Technical Specification</div>
                  <div className="w-16 shrink-0 text-center">Qty</div>
                  <div className="w-[4.75rem] shrink-0 text-center">Unit</div>
                  {showQuotedPrices && !isCartMode && (isRepLoggedIn || isAdminLoggedIn) && <div className="w-[4.75rem] shrink-0 text-center">Price</div>}
                  {orderRows.length > 1 && <div className="w-8 shrink-0" aria-hidden="true" />}
                </div>

                {/* Rows List */}
                <div data-theme-order-lines className="relative space-y-1.5 lg:space-y-0 lg:rounded-xl lg:border lg:border-slate-200 lg:bg-slate-50 lg:divide-y lg:divide-slate-200 lg:overflow-visible">
                  {orderRows.map((row, idx) => (
                    <div 
                      key={row.id}
                      data-order-row={row.id}
                      data-theme-order-item-row
                      className="p-1 sm:p-1 bg-slate-50 hover:bg-amber-50/30 border border-slate-200 hover:border-amber-300 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-x-1 gap-y-0.5 sm:gap-y-1 transition-all shadow-2xs lg:bg-transparent lg:hover:bg-transparent lg:border-0 lg:hover:border-transparent lg:rounded-none lg:shadow-none"
                    >
                      {/* First row: item number, supply type, and delete action */}
                      <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_2.5rem] items-center gap-1.5 sm:contents">
                        <div className="flex justify-center sm:w-8 sm:shrink-0">
                          <span className="w-6 h-6 rounded-lg bg-slate-900 text-amber-400 font-mono font-bold text-xs flex items-center justify-center">
                            {idx + 1}
                          </span>
                        </div>

                        <div className="w-full min-w-0 sm:w-32 sm:shrink-0">
                          <select
                            data-order-field="supply"
                            value={row.supplyType || ''}
                            onChange={(e) => handleRowChange(row.id, 'supplyType', e.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') focusOrderFieldNextFrame(row.id, 'description');
                            }}
                            className={`order-line-control w-full pl-2.5 pr-6 py-1.5 rounded-xl text-xs uppercase tracking-wide border cursor-pointer transition-colors ${
                              row.supplyType === 'Housing'
                                ? 'bg-amber-50 text-amber-950 border-amber-300 font-black focus:ring-1 focus:ring-amber-500'
                                : row.supplyType === 'Finish'
                                ? 'bg-emerald-50 text-emerald-950 border-emerald-300 font-black focus:ring-1 focus:ring-amber-500'
                                : row.supplyType
                                ? 'bg-sky-50 text-sky-950 border-sky-300 font-black focus:ring-1 focus:ring-amber-500'
                                : 'bg-white text-slate-600 border-slate-300 font-semibold focus:ring-1 focus:ring-amber-500'
                            }`}
                          >
                            <option value="">Select</option>
                            {orderSupplyTypes.map(option => (
                              <option key={option} value={option}>{option}</option>
                            ))}
                          </select>
                        </div>

                        {orderRows.length > 1 && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => handleRemoveRow(row.id)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-500 transition-colors sm:hidden"
                            title="Delete row"
                            aria-label={`Delete item ${idx + 1}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* 3. Item Name / Technical Specification */}
                      <div className="flex w-full min-w-0 items-center gap-2 sm:contents">
                        <div className="flex min-w-0 flex-1 items-center gap-2 sm:contents">
                          <OrderItemSuggestionInput
                            supplyType={row.supplyType}
                            value={row.description}
                            onChange={value => handleRowChange(row.id, 'description', value)}
                            taxPercentage={row.taxPercentage}
                            onTaxPercentageChange={value => handleRowChange(row.id, 'taxPercentage', value)}
                            onUnitChange={value => handleRowChange(row.id, 'unit', value)}
                            onEnterAfterSelect={() => focusOrderField(row.id, 'quantity')}
                            orderField="description"
                          />
                          <div className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px]" aria-label={"Tax percentage for item " + (idx + 1)}>
                            <span className="opacity-70">Tax</span><strong>{row.taxPercentage != null ? row.taxPercentage + "%" : "—"}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Compact Controls: Quantity & Unit */}
                      <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 col-span-3 sm:w-auto sm:flex-nowrap sm:shrink-0">
                        {/* 4. Quantity */}
                        <div className="w-[4.25rem] sm:w-16 shrink-0">
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            autoComplete="off"
                            data-order-field="quantity"
                            value={row.quantity}
                            onKeyDown={(event) => {
                              blockNonIntegerQuantityKeys(event);
                              handleOrderLineEnter(event, row.id, 'unit');
                            }}
                            onChange={(e) => handleRowChange(row.id, 'quantity', e.target.value)}
                            placeholder="Qty"
                            className="order-line-control w-full px-1.5 text-center rounded-xl border text-xs font-bold focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>

                        {/* Unit is controlled by the selected suggestion's unit setting. */}
                        <div className="w-[4.75rem] shrink-0">
                          <input
                            data-order-field="unit"
                            data-unit-select="true"
                            value={normalizeShortUnit(row.unit)}
                            aria-label={`Unit for order line ${idx + 1}`}
                            readOnly
                            onKeyDown={(event) => {
                              if (event.key !== 'Enter') return;
                              const nextRow = orderRows[idx + 1];
                              if (nextRow) {
                                focusOrderFieldNextFrame(nextRow.id, 'supply');
                              } else {
                                const newRowId = handleAddRow();
                                window.requestAnimationFrame(() => focusOrderField(newRowId, 'supply'));
                              }
                            }}
                            className="order-line-control w-full rounded-xl border text-xs font-bold text-center focus:outline-hidden cursor-default"
                          />
                        </div>

                        {showQuotedPrices && !isCartMode && (isRepLoggedIn || isAdminLoggedIn) && (
                          <div className="relative w-[4.75rem] shrink-0">
                            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500">₹</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              min="0"
                              step="0.01"
                              value={row.quotedPrice || ''}
                              onChange={(e) => handleRowChange(row.id, 'quotedPrice', e.target.value)}
                              placeholder="Price"
                              aria-label={`Quoted price for item ${idx + 1}`}
                              className="order-line-control w-full rounded-xl border py-1.5 pl-5 pr-1 text-right text-xs font-semibold focus:outline-hidden focus:ring-1 focus:ring-indigo-500"
                            />
                          </div>
                        )}

                        {/* Desktop Delete Row Button */}
                        {orderRows.length > 1 && (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => handleRemoveRow(row.id)}
                            className="hidden sm:inline-flex h-8 w-8 items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Delete this row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* + Add More Item Button */}
                <div className="pt-1 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddRow}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-800 hover:text-amber-900 bg-amber-50 hover:bg-amber-100 px-3.5 py-1.5 rounded-xl border border-amber-300 transition-colors cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add More Item</span>
                    </button>
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={clearOrderForm}
                      disabled={loading}
                      title="Clear all order and customer details"
                      aria-label="Clear order form"
                      className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Clear</span>
                    </button>
                  </div>

                  <span className="text-[11px] text-slate-500">
                    {orderRows.filter(r => r.description.trim()).length} of {orderRows.length} items filled
                  </span>
                </div>

                {/* Share Instructions / Special Pro
duction Notes */}
                {!isCartMode && (
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2 items-stretch">
                    <div data-theme-order-instructions className="h-full p-3 bg-amber-50/60 border border-amber-200 rounded-2xl flex flex-col gap-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-amber-700" />
                          <span>Production & Dispatch Instructions</span>
                        </label>
                        <span className="text-[10px] text-amber-700 font-semibold">Optional</span>
                      </div>
                      <textarea
                        value={shareInstructions}
                        onChange={(e) => setShareInstructions(e.target.value)}
                        placeholder=""
                        rows={2}
                        className="w-full flex-1 min-h-14 px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs text-slate-900 focus:ring-1 focus:ring-amber-500 outline-none resize-none shadow-2xs"
                      />
                    </div>

                    {/* Commercial Estimate PI Checkbox */}
                    <div data-theme-order-proforma className="h-full p-3 bg-blue-50/80 border border-blue-200 rounded-2xl flex flex-col gap-2 shadow-2xs">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={inquiryPiRequired}
                            onChange={(e) => setInquiryPiRequired(e.target.checked)}
                            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                          />
                          <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                            <FileText className="w-3.5 h-3.5 text-blue-600" />
                            Request Proforma Invoice
                          </span>
                        </label>
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={generatePiHere}
                            onChange={(event) => {
                              setGeneratePiHere(event.target.checked);
                              if (event.target.checked) setInquiryPiRequired(true);
                            }}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                          />
                          <span className="text-xs font-bold text-emerald-900">Generate here</span>
                        </label>
                      </div>
                      {inquiryPiRequired && (
                        <input
                          type="text"
                          value={inquiryPiInstructions}
                          onChange={(e) => setInquiryPiInstructions(e.target.value)}
                          placeholder=""
                          className="w-full px-3 py-1.5 bg-white border border-blue-300 rounded-xl text-xs text-slate-900 focus:ring-1 focus:ring-blue-500 outline-none"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* SECTION C: ACTION BUTTONS */}
              <div className="pt-2">
                {isCartMode ? (
                  /* Mode 1: Cart Mode - Add Your Order to Cart */
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={isOrderingBlockedDueToRep || loading || orderRows.every(r => !r.description.trim())}
                      onClick={handleAddOrderToCart}
                      className={`w-full py-3.5 px-6 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-lg transition-all ${
                        isOrderingBlockedDueToRep
                          ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
                          : 'bg-gradient-to-r from-blue-600 via-blue-500 to-blue-600 hover:from-blue-500 hover:to-blue-400 text-white cursor-pointer active:scale-98 disabled:opacity-50'
                      }`}
                      id="btn-modal-add-to-cart"
                    >
                      {isOrderingBlockedDueToRep ? (
                        <>
                          <Lock className="w-5 h-5 text-slate-400" />
                          <span>Ordering Paused (Rep Inactive)</span>
                        </>
                      ) : (
                        <>
                          <ShoppingCart className="w-5 h-5 text-white" />
                          <span>Add Your Order to Cart</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : isCustomerLoggedIn ? (
                  /* Mode 2: Customer Standalone - Send Inquiry to Sales Rep */
                  <div className="space-y-2.5">
                    <div className={`w-full flex items-stretch overflow-hidden rounded-2xl shadow-lg ${isOrderingBlockedDueToRep ? 'border border-slate-300 bg-slate-200' : 'bg-amber-500'}`}>
                      {!isOrderingBlockedDueToRep && (
                        <label className="w-12 shrink-0 flex flex-col items-center justify-center gap-1 bg-emerald-50 cursor-pointer" title="Send WhatsApp notification">
                          <input type="checkbox" checked={sendWhatsapp} onChange={(e) => setSendWhatsapp(e.target.checked)} aria-label="Send WhatsApp notification with inquiry" className="w-4 h-4 accent-emerald-600 cursor-pointer" />
                          <WhatsAppBrandIcon className="w-5 h-5 text-emerald-700" />
                        </label>
                      )}
                      <button
                        type="button"
                        disabled={isOrderingBlockedDueToRep || loading || orderRows.every(r => !r.description.trim())}
                        onClick={() => handleSubmitToCrm(sendWhatsapp)}
                        className={`flex-1 min-w-0 py-3.5 px-3 font-black text-sm flex items-center justify-center gap-2.5 transition-all ${
                          isOrderingBlockedDueToRep
                            ? 'text-slate-500 cursor-not-allowed shadow-none'
                            : 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 cursor-pointer active:scale-98 disabled:opacity-50'
                        }`}
                      >
                        {isOrderingBlockedDueToRep ? (
                          <>
                            <Lock className="w-4 h-4 text-slate-400" />
                            <span>Ordering Paused (Rep Inactive)</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-4 h-4 fill-slate-950" />
                            <span>{loading ? 'Submitting Order...' : sendWhatsapp ? 'Send Inquiry to Sales Representative' : 'Send Inquiry (CRM Only)'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  /* Mode 3: Sales Rep & Admin - UNIFIED DUAL BUTTON AREA (SIDE BY SIDE ON MOBILE) */
                  <div className="space-y-2.5">
                    <div className={`grid ${canPlaceCustomOrder && canShowDirectFactoryOrder ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5 sm:gap-3`}>
                      {/* Option 1: Send to CRM */}
                      {canPlaceCustomOrder && (
                        <button
                          type="button"
                          disabled={loading || orderRows.every(r => !r.description.trim())}
                          onClick={() => handleSubmitToCrm(true)}
                          className="min-w-0 min-h-12 sm:min-h-14 rounded-2xl overflow-hidden shadow-md border border-slate-700 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 hover:from-slate-800 hover:to-slate-700 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 text-center"
                          title="Send to CRM"
                        >
                          <Send className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                          <span className="font-black text-xs !text-white whitespace-normal break-words leading-tight">Send to CRM</span>
                        </button>
                      )}

                      {/* Option 2: Place Direct Order */}
                      {canShowDirectFactoryOrder && (
                        <button
                          type="button"
                          disabled={loading || orderRows.every(r => !r.description.trim())}
                          onClick={() => {
                            if (validateInputs()) {
                              setShowSlaPriorityPopup(true);
                            }
                          }}
                          className="min-w-0 min-h-12 sm:min-h-14 rounded-2xl overflow-hidden shadow-lg shadow-blue-900/30 border border-blue-500/40 bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-700 hover:from-blue-600 hover:to-indigo-500 text-white font-extrabold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 text-center"
                          title="Place Direct Order"
                        >
                          <Factory className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                          <span className="font-black text-xs !text-white whitespace-normal break-words leading-tight">Place Direct Order</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. SLA & EMERGENCY PRIORITY POPUP MODAL (Triggers when clicking 'Place Direct Factory Order') */}
      {showSlaPriorityPopup && (
        <div role="dialog" aria-modal="true" aria-labelledby="factory-sla-priority-title" className="fixed inset-0 z-[70] flex items-start sm:items-center justify-center p-2 sm:p-3 pt-14 sm:pt-3 bg-slate-950/85 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150">
          <div 
            data-theme-surface-level="2" className="bg-white rounded-3xl shadow-2xl max-w-lg w-full max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border flex flex-col my-auto sm:my-0"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Popup Header */}
            <div data-theme-navigation className="p-4 flex items-center justify-between border-b">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md shrink-0">
                  <Factory className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="factory-sla-priority-title" data-theme-foreground="navigation" className="font-black text-sm tracking-tight">
                    Select Delivery Timeline & Emergency Priority
                  </h3>
                  <p data-theme-foreground="navigation" className="text-[11px] font-semibold opacity-80">
                    Direct Factory Dispatch Options
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setShowSlaPriorityPopup(false)}
                data-theme-foreground="navigation" className="p-1.5 rounded-xl hover:bg-black/10 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Popup Body */}
            <div className="p-5 space-y-4">
              {/* Delivery Timeline SLA Dropdown */}
              <div className="space-y-1.5 bg-amber-50/80 border border-amber-200/90 rounded-2xl p-3.5">
                <label className="text-xs font-black text-slate-900 block uppercase tracking-wider">
                  Select Delivery Timeline SLA (Days)
                </label>
                <select
                  value={deliveryTimeline}
                  onChange={(e) => setDeliveryTimeline(Number(e.target.value))}
                  className="w-full p-2.5 bg-white border border-amber-300 rounded-xl text-xs font-bold text-slate-900 focus:ring-2 focus:ring-amber-500 outline-none cursor-pointer shadow-2xs"
                >
                  <option value={0}>0 Days (Deliver TODAY - Very Urgent) 🚨</option>
                  <option value={1}>1 Day (Deliver TOMORROW - Very Urgent) ⚡</option>
                  <option value={2}>2 Days (Deliver Day After Tomorrow)</option>
                  <option value={3}>3 Days (Deliver in 3 Days)</option>
                  <option value={4}>4 Days (4 Days - Standard Factory SLA) [Default]</option>
                  <option value={5}>5 Days (Deliver in 5 Days)</option>
                  <option value={7}>7 Days (Deliver in 7 Days)</option>
                  <option value={10}>10 Days (Deliver in 10 Days)</option>
                </select>
                <p className="text-[10px] text-amber-900 font-medium italic">
                  Default factory SLA is 4 Days. Select 0 or 1 Day for urgent project dispatches.
                </p>
              </div>

              {/* Emergency Production Priority Checkbox */}
              <div className="p-3.5 bg-red-50/80 border border-red-200 rounded-2xl flex items-start gap-3">
                <input
                  type="checkbox"
                  id="popup_emergency_priority"
                  checked={emergencyProduction}
                  onChange={(e) => setEmergencyProduction(e.target.checked)}
                  className="w-4 h-4 rounded text-red-600 focus:ring-red-500 border-red-300 cursor-pointer mt-0.5"
                />
                <label htmlFor="popup_emergency_priority" className="text-xs font-bold text-slate-900 cursor-pointer select-none">
                  <span className="text-red-600 font-black block">🚨 EMERGENCY PRODUCTION PRIORITY</span>
                  <span className="text-[11px] text-slate-600 font-medium block mt-0.5 leading-snug">
                    Mark order with urgent priority stamp to bypass standard production queue in Factory Head Dashboard.
                  </span>
                </label>
              </div>

              {/* Actions in Popup */}
              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowSlaPriorityPopup(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={async () => {
                    setShowSlaPriorityPopup(false);
                    await handlePlaceDirectFactoryOrder();
                  }}
                  className="px-5 py-2.5 bg-gradient-to-r from-blue-700 via-indigo-600 to-blue-700 hover:from-blue-600 hover:to-indigo-500 text-white font-extrabold text-xs rounded-xl flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  <Factory className="w-4 h-4 text-cyan-300" />
                  <span>{loading ? 'Processing...' : 'Send Direct to Factory'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {showWhatsAppSharePopup && whatsappShareUrl && (
        <div role="dialog" aria-modal="true" aria-labelledby="order-whatsapp-share-title" data-theme-overlay="true" className="fixed inset-0 z-[90] flex items-center justify-center p-3 backdrop-blur-sm">
          <div data-theme-surface-level="2" className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--theme-surface-border-2,#cbd5e1)] shadow-2xl">
            <div data-theme-navigation="true" className="flex items-center justify-between gap-3 border-b border-[var(--theme-surface-border-3,#cbd5e1)] px-4 py-3" style={{ backgroundColor: 'var(--theme-navigation, #0b1220)', color: 'var(--theme-navigation-text, #ffffff)' }}>
              <div className="flex min-w-0 items-center gap-2">
                <WhatsAppBrandIcon className="h-5 w-5 shrink-0 text-emerald-400" />
                <h3 id="order-whatsapp-share-title" data-theme-foreground="navigation" className="truncate text-sm font-black sm:text-base">Send order to customer via WhatsApp</h3>
              </div>
              <button
                type="button"
                onClick={() => { setShowWhatsAppSharePopup(false); setWhatsappShareUrl(null); }}
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-700 text-white shadow-sm transition-colors hover:bg-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                aria-label="Close WhatsApp share"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div data-theme-surface-level="2" className="space-y-3 p-4" style={{ color: 'var(--theme-surface-text-2, #334155)' }}>
              <p className="text-sm">The order is saved. Review the message below, then copy or share it.</p>
              <div
                role="textbox"
                aria-label="WhatsApp order message preview"
                aria-readonly="true"
                tabIndex={0}
                className="max-h-[45vh] min-h-28 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border p-3 text-sm leading-relaxed"
                style={{
                  backgroundColor: 'var(--theme-input, #f8fafc)',
                  color: 'var(--theme-input-text, #0f172a)',
                  borderColor: 'var(--theme-input-border, #94a3b8)'
                }}
              >
                {preparedWhatsAppMessage || 'The prepared WhatsApp message is unavailable.'}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => { void copyPreparedWhatsAppMessage(); }}
                  className="inline-flex h-11 min-w-0 w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold shadow-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                  data-theme-button="primary"
                >
                  <Copy className="h-4 w-4 shrink-0" />
                  <span>Copy Text</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void shareWhatsAppUrl(whatsappShareUrl, 'Send order to customer via WhatsApp').then(shared => {
                      if (shared) {
                        setShowWhatsAppSharePopup(false);
                        setWhatsappShareUrl(null);
                      }
                    });
                  }}
                  className="inline-flex h-11 min-w-0 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                >
                  <WhatsAppBrandIcon className="h-4 w-4 shrink-0" />
                  <span className="truncate">Share via apps</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {piFlowTarget && (
        <GenerateHerePIFlow
          target={piFlowTarget}
          actorName={memberUser?.name || salesRepUser?.name || adminUser?.name || currentUser?.fullName || 'Order Creator'}
          onDismiss={() => setPiFlowTarget(null)}
        />
      )}
    </>
  );
};

