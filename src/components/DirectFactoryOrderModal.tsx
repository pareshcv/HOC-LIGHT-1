import React, { useState, useEffect, useRef } from 'react';
import type { ItemTaxPercentage } from '../utils/orderItemTax';
import { useOrderSupplyTypes } from '../utils/useOrderSupplyTypes';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { IndiaLocationFields } from './common/IndiaLocationFields';
import { Customer, SalesRepresentative, OrderItem } from '../types';
import { buildFactoryOrderWhatsAppUrl } from '../utils/factoryOrderWhatsApp';
import {
  formatUniversalItemLine,
  DEFAULT_UNITS,
  normalizeShortUnit,
  ORDER_SUPPLY_TYPES,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys,
  SupplyType
} from '../utils/universalOrderItemUtils';
import { 
  Factory, 
  X, 
  Plus, 
  Trash2, 
  FileText, 
  Clock, 
  AlertCircle, 
  CheckCircle2, 
  Store, 
  User, 
  Phone, 
  MapPin, 
  ShieldCheck, 
  Zap, 
  Sliders, 
  Check, 
  Search,
  Building,
  MessageCircle
} from 'lucide-react';

import { WhatsAppToggleCheckbox } from './common/WhatsAppToggleCheckbox';
import OrderItemSuggestionInput from './common/OrderItemSuggestionInput';
import { getDefaultOrderUnit } from '../utils/orderItemUnits';
import { GenerateHerePIFlow, type GenerateHerePiTarget } from './dashboard/GenerateHerePIFlow';

export interface DirectOrderItem {
  id: string;
  productName: string;
  supplyType: SupplyType;
  quantity: number | string;
  unit: string;
  taxPercentage?: ItemTaxPercentage | null;
}

const DIRECT_ORDER_CUSTOMER_CACHE_MS = 5 * 60 * 1000;
const directOrderCustomerCache = new Map<string, { savedAt: number; customers: Customer[] }>();

interface DirectFactoryOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  salesRepUser: SalesRepresentative | null;
  isAdmin?: boolean;
}

export const DirectFactoryOrderModal: React.FC<DirectFactoryOrderModalProps> = ({
  isOpen,
  onClose,
  salesRepUser,
  isAdmin = false
}) => {
  const orderSupplyTypes = useOrderSupplyTypes();
  const directSubmissionRef = useRef<{ key: string; payload: string } | null>(null);
  // WhatsApp Notification Toggle State
  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [whatsappFallbackUrl, setWhatsappFallbackUrl] = useState('');

  // Client selection mode
  const [clientMode, setClientMode] = useState<'existing' | 'manual'>('existing');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);

  // Manual client fields
  const [manualShopName, setManualShopName] = useState('');
  const [manualCustomerName, setManualCustomerName] = useState('');
  const [manualMobile, setManualMobile] = useState('');
  const [manualCity, setManualCity] = useState('');
  const [manualState, setManualState] = useState('');
  const [manualAddress, setManualAddress] = useState('');

  // Order Line Items (Matching Custom Order Modal Style)
  const [items, setItems] = useState<DirectOrderItem[]>([
    { id: '1', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' },
    { id: '2', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' },
    { id: '3', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' }
  ]);

  // Production and Commercial Settings
  const [makePi, setMakePi] = useState(false);
  const [generatePiHere, setGeneratePiHere] = useState(false);
  const [piFlowTarget, setPiFlowTarget] = useState<GenerateHerePiTarget | null>(null);
  const [piInstructions, setPiInstructions] = useState('');
  const [factoryInstructions, setFactoryInstructions] = useState('');
  const [readyStockQty, setReadyStockQty] = useState<number>(0);
  const [deliveryTimeline, setDeliveryTimeline] = useState<number>(4);
  const [emergencyProduction, setEmergencyProduction] = useState(false);

  // Form submission states
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Fetch customers for sales rep
  useEffect(() => {
    if (!isOpen) return;
    setSuccessMessage(null);
    setErrorMessage(null);

    const loadCustomers = async () => {
      const repId = salesRepUser?.id;
      const cacheKey = isAdmin ? 'admin:all' : repId ? `rep:${repId}` : 'all';
      const cached = directOrderCustomerCache.get(cacheKey);
      if (cached) setCustomers(cached.customers);
      const cacheIsFresh = Boolean(cached && Date.now() - cached.savedAt < DIRECT_ORDER_CUSTOMER_CACHE_MS);
      setLoadingCustomers(!cacheIsFresh);
      if (cacheIsFresh) {
        setLoadingCustomers(false);
        return;
      }

      try {
        const url = repId && !isAdmin ? `/api/customers?salesRepId=${repId}` : '/api/customers';
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            setCustomers(data);
            directOrderCustomerCache.set(cacheKey, { savedAt: Date.now(), customers: data });
          }
        }
      } catch (e) {
        console.error('Error fetching customers:', e);
      } finally {
        setLoadingCustomers(false);
      }
    };

    loadCustomers();
  }, [isOpen, salesRepUser, isAdmin]);

  if (!isOpen) return null;

  // Selected customer details
  const selectedCustomer = customers.find(c => c.id === selectedCustomerId);

  // Filtered customer list for search
  const filteredCustomers = customers.filter(c => {
    const q = customerSearchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (c.shopName && c.shopName.toLowerCase().includes(q)) ||
      (c.fullName && c.fullName.toLowerCase().includes(q)) ||
      (c.mobile && c.mobile.includes(q)) ||
      (c.city && c.city.toLowerCase().includes(q))
    );
  });

  // Items calculation
  const totalOrderedQty = items.reduce((sum, it) => sum + (Math.max(0, Number(it.quantity)) || 0), 0);
  const toManufactureQty = Math.max(0, totalOrderedQty - (Math.max(0, Number(readyStockQty)) || 0));

  const handleAddItem = () => {
    setItems(prev => [
      ...prev,
      {
        id: `row-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        productName: '',
        supplyType: 'Finish',
        quantity: '',
        unit: 'Pcs',
        taxPercentage: null
      }
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) {
      setItems([{
        id: `row-${Date.now()}`,
        productName: '',
        supplyType: 'Finish',
        quantity: '',
        unit: 'Pcs'
      }]);
      return;
    }
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: keyof DirectOrderItem, value: any) => {
    setItems(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const advanceToNextInput = (currentTarget: HTMLElement) => {
    const rowContainer = currentTarget.closest('.grid');
    if (!rowContainer) return;
    const focusables = Array.from(rowContainer.querySelectorAll('input, select')) as HTMLElement[];
    const idx = focusables.indexOf(currentTarget);
    if (idx >= 0 && idx < focusables.length - 1) {
      focusables[idx + 1].focus();
    }
  };

  const handleKeyDownNav = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar' || e.code === 'Space') {
      e.preventDefault();
      advanceToNextInput(e.currentTarget);
    }
  };

  const handleChangeWithSpaceNav = (idx: number, field: keyof DirectOrderItem, val: string, e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    // If mobile virtual keyboard enters a trailing space
    if (typeof val === 'string' && val.endsWith(' ') && val.length > 1) {
      const trimmed = val.trim();
      handleItemChange(idx, field, trimmed);
      advanceToNextInput(e.currentTarget);
      return;
    }
    handleItemChange(idx, field, val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setWhatsappFallbackUrl('');

    // Validate Client
    let finalShopName = '';
    let finalCustomerName = '';
    let finalMobile = '';
    let finalCity = '';
    let finalState = '';
    let finalAddress = '';
    let customerId = '';

    if (clientMode === 'existing') {
      if (!selectedCustomer) {
        setErrorMessage('Please select an existing customer shop or switch to manual client entry.');
        return;
      }
      customerId = selectedCustomer.id;
      finalShopName = selectedCustomer.shopName;
      finalCustomerName = selectedCustomer.fullName;
      finalMobile = selectedCustomer.mobile;
      finalCity = selectedCustomer.city;
      finalState = selectedCustomer.state || '';
      finalAddress = selectedCustomer.address || '';
    } else {
      if (!manualShopName.trim()) {
        setErrorMessage('Client Shop / Business Name is required.');
        return;
      }
      if (!manualMobile.trim() || manualMobile.replace(/[^0-9]/g, '').length < 10) {
        setErrorMessage('Valid 10-digit Client Contact Number is required.');
        return;
      }
      finalShopName = manualShopName.trim();
      finalCustomerName = manualCustomerName.trim() || finalShopName;
      finalMobile = manualMobile.replace(/[^0-9]/g, '').slice(-10);
      if (!manualState.trim() || !manualCity.trim()) {
        setErrorMessage('Please select a State / Union Territory and District.');
        return;
      }
      finalCity = manualCity.trim();
      finalState = manualState.trim();
      finalAddress = manualAddress.trim();
    }

    // Validate Items
    const validItems = items.filter(it => it.productName && it.productName.trim().length > 0);
    if (validItems.length === 0) {
      setErrorMessage('Please enter at least one item / product name in the order form.');
      return;
    }

    for (const it of validItems) {
      if (it.taxPercentage == null || ![0, 5, 12, 18, 28].includes(Number(it.taxPercentage))) {
        setErrorMessage(`Select the tax percentage for "${it.productName}".`);
        return;
      }
      if (!it.quantity || Number(it.quantity) <= 0) {
        setErrorMessage(`Please enter a valid positive quantity for "${it.productName}".`);
        return;
      }
    }

    setSubmitting(true);

    try {
      const payload = {
        customerId,
        customerName: finalCustomerName,
        customerShopName: finalShopName,
        customerMobile: finalMobile,
        customerCity: finalCity,
        customerState: finalState,
        state: finalState,
        customerAddress: finalAddress,
        salesRepId: salesRepUser?.id,
        salesRepName: salesRepUser?.name || 'Field Representative',
        salesRepMobile: salesRepUser?.mobile || '',
        items: validItems.map(it => ({
          productName: it.productName.trim(),
          modelNumber: 'Custom',
          customName: it.productName.trim(),
          description: it.productName.trim(),
          variant: it.productName.trim(),
          supplyType: it.supplyType || 'Finish',
          itemType: it.supplyType || 'Finish',
          isCustom: true,
          quantity: Number(it.quantity),
          unit: normalizeShortUnit(it.unit),
          taxPercentage: it.taxPercentage
        })),
        makePi: makePi || generatePiHere,
        piRequired: makePi || generatePiHere,
        generatePiHere,
        piInstructions: makePi || generatePiHere ? piInstructions.trim() : undefined,
        factoryInstructions: factoryInstructions.trim(),
        notes: factoryInstructions.trim(),
        readyStockQty: Number(readyStockQty) || 0,
        toManufactureQty,
        deliveryTimeline: Number(deliveryTimeline),
        emergencyProduction,
        createdBy: salesRepUser?.name || 'Sales Representative',
        createdRole: isAdmin ? 'admin' : 'sales_rep'
      };
      const submissionPayload = JSON.stringify(payload);
      if (!directSubmissionRef.current || directSubmissionRef.current.payload !== submissionPayload) {
        const randomPart = typeof crypto !== 'undefined' && 'randomUUID' in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        directSubmissionRef.current = { key: `direct-${randomPart}`, payload: submissionPayload };
      }
      (payload as any).clientSubmissionId = directSubmissionRef.current.key;

      const res = await fetch('/api/crm/direct-factory-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const responseText = await res.text();
      let data: any;
      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Direct factory order returned a non-JSON response.', {
          status: res.status,
          requestId: res.headers.get('X-Request-ID'),
          contentType: res.headers.get('content-type'),
          responsePreview: responseText.slice(0, 200),
          parseError
        });
        setSubmitting(false);
        setErrorMessage(`The server returned an unreadable response (HTTP ${res.status}). Refresh the order list before retrying.`);
        return;
      }
      setSubmitting(false);

      if (!res.ok || !data.success) {
        setErrorMessage(data.message || data.error || 'Failed to place direct factory order.');
      } else {
        directSubmissionRef.current = null;
        // A confirmed server success is the only point at which the draft is cleared.
        // Validation, network, version, and persistence errors leave the entered data intact.
        setSelectedCustomerId('');
        setClientMode('existing');
        setCustomerSearchQuery('');
        setIsCustomerDropdownOpen(false);
        setManualShopName('');
        setManualCustomerName('');
        setManualMobile('');
        setManualCity('');
        setManualState('');
        setManualAddress('');
        setItems([
          { id: '1', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' },
          { id: '2', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' },
          { id: '3', productName: '', supplyType: 'Finish', quantity: '', unit: 'Pcs' }
        ]);
        setMakePi(false);
        setGeneratePiHere(false);
        setPiInstructions('');
        setFactoryInstructions('');
        setReadyStockQty(0);
        setDeliveryTimeline(4);
        setEmergencyProduction(false);
        setSuccessMessage(`Order #${data.order?.id || 'Created'} successfully placed!`);
        if (generatePiHere && data.order?.id) {
          setPiFlowTarget({
            kind: 'order',
            id: String(data.order.id),
            referenceId: String(data.order.masterOrderId || data.order.id),
            party: data.order.customerShopName || data.order.customerName || finalShopName,
            mobile: data.order.customerMobile || finalMobile,
            customerCity: data.order.customerCity || data.order.city || finalCity,
            items: data.order.items || payload.items
          });
        }
        const whatsappUrl = sendWhatsapp
          ? data.whatsappUrl || buildFactoryOrderWhatsAppUrl(data.order || {
              id: data.order?.id,
              customerName: finalCustomerName,
              customerShopName: finalShopName,
              customerMobile: finalMobile,
              shareInstructions: factoryInstructions.trim(),
              items: payload.items
            }, finalMobile)
          : null;
        if (whatsappUrl) setWhatsappFallbackUrl(whatsappUrl);
        // Notify pipeline components
        window.dispatchEvent(new CustomEvent('order-created', { detail: data.order }));
        // Keep the successful order visible until the user shares or closes it.
        if (!whatsappUrl && !generatePiHere) {
          setTimeout(() => {
            onClose();
          }, 1500);
        }
      }
    } catch {
      setSubmitting(false);
      setErrorMessage('Network error while creating direct factory order.');
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-1 sm:p-4 pt-14 sm:pt-4 bg-slate-950/80 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-3xl shadow-2xl max-w-[calc(100vw-8px)] sm:max-w-3xl w-full my-auto sm:my-0 overflow-hidden border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        id="direct-factory-order-modal"
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-slate-950 via-blue-950 to-slate-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-blue-600 to-indigo-500 text-white flex items-center justify-center font-black shadow-lg shadow-blue-500/20 shrink-0 border border-blue-400/30">
              <Factory className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm sm:text-base text-white tracking-tight">
                  Direct Factory Order
                </h3>
                <span className="text-[10px] bg-blue-500/20 text-blue-400 border border-blue-400/30 px-2 py-0.5 rounded-full font-black uppercase tracking-wider">
                  Sales Rep Portal
                </span>
              </div>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-4 sm:p-6 space-y-5 text-xs">
          {/* Error & Success Messages */}
          {errorMessage && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-2xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {successMessage && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="font-bold">{successMessage}</span>
              {whatsappFallbackUrl && (
                <button type="button" onClick={() => { void shareWhatsAppUrl(whatsappFallbackUrl, 'Share factory order').then(shared => { if (shared) onClose(); }); }} className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-[11px] font-black text-white">
                  <MessageCircle className="h-3.5 w-3.5" /> Share
                </button>
              )}
            </div>
          )}

          {/* SECTION 1: Customer Selection */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-blue-600 tracking-wider flex items-center gap-1.5">
                <Store className="w-3.5 h-3.5 text-blue-600" />
                <span>1. Customer & Delivery Destination</span>
              </span>
              <div className="flex bg-slate-200/80 p-0.5 rounded-lg text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setClientMode('existing')}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    clientMode === 'existing' 
                      ? 'bg-white text-slate-900 shadow-xs' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Select Existing Shop
                </button>
                <button
                  type="button"
                  onClick={() => setClientMode('manual')}
                  className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                    clientMode === 'manual' 
                      ? 'bg-white text-slate-900 shadow-xs' 
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  New / Walk-in Client
                </button>
              </div>
            </div>

            {clientMode === 'existing' ? (
              <div className="space-y-2">
                <div className="relative">
                  <div 
                    onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl flex items-center justify-between cursor-pointer hover:border-blue-500 transition-colors"
                  >
                    {selectedCustomer ? (
                      <div className="flex items-center gap-2">
                        <Building className="w-4 h-4 text-blue-600 shrink-0" />
                        <div>
                          <span className="font-bold text-slate-900">{selectedCustomer.shopName}</span>
                          <span className="text-slate-500 text-[11px] ml-1.5">({selectedCustomer.fullName} · {selectedCustomer.city})</span>
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400">Choose customer shop...</span>
                    )}
                    <Search className="w-4 h-4 text-slate-400" />
                  </div>

                  {isCustomerDropdownOpen && (
                    <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-slate-200 rounded-2xl shadow-xl z-20 overflow-hidden max-h-56 flex flex-col">
                      <div className="p-2 border-b border-slate-100 bg-slate-50">
                        <input
                          type="text"
                          placeholder="Search shop, name, city, phone..."
                          value={customerSearchQuery}
                          onChange={(e) => setCustomerSearchQuery(e.target.value)}
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs outline-none focus:border-blue-500"
                          autoFocus
                        />
                      </div>
                      <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
                        {loadingCustomers ? (
                          <div className="p-3 text-center text-slate-400 text-xs">Loading customers...</div>
                        ) : filteredCustomers.length === 0 ? (
                          <div className="p-3 text-center text-slate-400 text-xs">No matching customers found</div>
                        ) : (
                          filteredCustomers.map(c => (
                            <button
                              type="button"
                              key={c.id}
                              onClick={() => {
                                setSelectedCustomerId(c.id);
                                setIsCustomerDropdownOpen(false);
                              }}
                              className={`w-full p-2.5 text-left hover:bg-blue-50/60 cursor-pointer flex items-center justify-between transition-colors ${
                                selectedCustomerId === c.id ? 'bg-blue-50 text-blue-900 font-bold' : 'text-slate-700'
                              }`}
                            >
                              <div>
                                <div className="font-bold text-xs">{c.shopName}</div>
                                <div className="text-[10px] text-slate-500">{c.fullName} · +91 {c.mobile} · {c.city}</div>
                              </div>
                              {selectedCustomerId === c.id && (
                                <Check className="w-4 h-4 text-blue-600 shrink-0" />
                              )}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {selectedCustomer && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 bg-blue-50/50 p-2.5 rounded-xl border border-blue-200/60 text-[11px]">
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Contact Person</span>
                      <span className="font-semibold text-slate-800">{selectedCustomer.fullName}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">Phone / WhatsApp</span>
                      <span className="font-semibold text-slate-800">+91 {selectedCustomer.mobile}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[9px] uppercase font-bold">City / Location</span>
                      <span className="font-semibold text-slate-800">{selectedCustomer.city}</span>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Shop / Business Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Mahavir Lights & Electricals"
                      value={manualShopName}
                      onChange={(e) => setManualShopName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Contact Person Name</label>
                    <input
                      type="text"
                      placeholder="e.g. Ramesh Patel"
                      value={manualCustomerName}
                      onChange={(e) => setManualCustomerName(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Mobile Number (10 digits) *</label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. 9876543210"
                    value={manualMobile}
                    onChange={(e) => setManualMobile(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl font-mono text-xs outline-none focus:border-blue-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <IndiaLocationFields
                    state={manualState}
                    district={manualCity}
                    onStateChange={setManualState}
                    onDistrictChange={setManualCity}
                    stateLabel="State / UT *"
                    districtLabel="District *"
                    stateClassName="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                    districtClassName="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                    preserveLegacyDistrict={false}
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivery Address (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Ring Road, Near Textile Market"
                    value={manualAddress}
                    onChange={(e) => setManualAddress(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* SECTION 2: Order Line Items & Specifications (Matching Custom Order Modal Style) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-blue-600" />
                <span>2. Order Line Items & Specifications</span>
              </span>
              <span className="text-[11px] text-slate-500">
                Row-by-row specification with quantity & unit
              </span>
            </div>

            {/* Table Header */}
            <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              <div className="col-span-1 text-center">#</div>
              <div className="col-span-7">Product Details & Specifications</div>
              <div className="col-span-2 text-center">Quantity</div>
              <div className="col-span-2 text-center">Unit</div>
            </div>

            <div className="space-y-1.5">
              {items.map((item, idx) => (
                <div 
                  key={item.id} 
                  data-theme-order-item-row className="p-1 sm:p-1.5 bg-slate-50 border border-slate-200 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center gap-x-1.5 gap-y-0.5 sm:gap-y-1.5 hover:border-blue-300 transition-colors"
                >
                  {/* Row Number */}
                  <div className="flex items-center gap-1.5 sm:contents">
                    <span className="w-6 h-6 shrink-0 rounded-lg bg-blue-600 text-white font-mono font-black text-xs flex items-center justify-center">
                      {idx + 1}
                    </span>
                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="order-3 sm:hidden text-rose-500 hover:text-rose-700 p-1 rounded-lg hover:bg-rose-50 cursor-pointer"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                    {/* Product Details & Specifications */}
                    <select
                      value={item.supplyType || 'Finish'}
                      onChange={(e) => {
                        const supplyType = e.target.value;
                        handleItemChange(idx, 'supplyType', supplyType);
                        handleItemChange(idx, 'unit', getDefaultOrderUnit(supplyType, item.productName));
                      }}
                      aria-label={`Order line ${idx + 1} supply type`}
                      className="order-line-control min-w-0 flex-1 sm:w-32 sm:flex-none rounded-xl border px-2 text-xs font-bold uppercase tracking-wide"
                    >
                      {orderSupplyTypes.map(option => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <OrderItemSuggestionInput supplyType={item.supplyType || 'Finish'} value={item.productName || ''} onChange={(value) => handleItemChange(idx, 'productName', value)} taxPercentage={item.taxPercentage} onTaxPercentageChange={value => handleItemChange(idx, 'taxPercentage', value)} onUnitChange={value => handleItemChange(idx, 'unit', value)} placeholder={`Order Line ${idx + 1}: Description / specifications...`} className="relative min-w-0 flex-1" />
                    <div className="inline-flex min-h-7 shrink-0 items-center gap-1 rounded-lg border px-2 text-[11px]" aria-label={"Tax percentage for order line " + (idx + 1)}>
                      <span className="opacity-70">Tax</span><strong>{item.taxPercentage != null ? item.taxPercentage + "%" : "—"}</strong>
                    </div>
                  </div>

                  {/* Compact Controls: Quantity & Unit */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <div className="w-[4.25rem] sm:w-16 shrink-0">
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        required
                        placeholder="Qty"
                        value={item.quantity === '' || item.quantity === undefined ? '' : String(item.quantity)}
                        onKeyDown={blockNonIntegerQuantityKeys}
                        onChange={(e) => handleItemChange(idx, 'quantity', sanitizeIntegerQuantityInput(e.target.value))}
                        className="order-line-control w-full px-1.5 text-center rounded-xl border text-xs font-bold font-mono outline-none focus:border-blue-500"
                      />
                    </div>

                    <div className="w-[4.75rem] shrink-0">
                      <input data-unit-select="true" aria-label={`Unit for order line ${idx + 1}`} value={normalizeShortUnit(item.unit || getDefaultOrderUnit(item.supplyType, item.productName))} readOnly className="order-line-control w-full rounded-xl border text-xs font-bold text-center outline-none cursor-default" />
                    </div>

                    {items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveItem(idx)}
                        className="hidden sm:flex p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* + Add More Row Button at Bottom */}
            <div className="pt-1 flex items-center justify-between">
              <button
                type="button"
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-700 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-xl border border-blue-300 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add More Row</span>
              </button>
              <span className="text-[11px] text-slate-500">
                {items.length} item line{items.length > 1 ? 's' : ''} added
              </span>
            </div>
          </div>

          {/* SECTION 3: Production Routing & Stock Balance */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
              <Factory className="w-3.5 h-3.5 text-blue-600" />
              <span>3. Factory Stock & Manufacturing Breakdown</span>
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-white rounded-xl border border-slate-200">
                <span className="text-slate-400 font-bold block text-[10px] uppercase">Total Ordered</span>
                <span className="text-base font-black text-slate-900 font-mono">{totalOrderedQty} Units</span>
              </div>

              <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200">
                <label className="text-emerald-800 font-bold block text-[10px] uppercase mb-1">
                  Ready Stock Available
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={readyStockQty === 0 ? '0' : String(readyStockQty)}
                  onKeyDown={blockNonIntegerQuantityKeys}
                  onChange={(e) => {
                    const digits = sanitizeIntegerQuantityInput(e.target.value);
                    const next = digits === '' ? 0 : parseInt(digits, 10);
                    setReadyStockQty(Math.min(totalOrderedQty, Math.max(0, next)));
                  }}
                  className="w-full px-2.5 py-1 bg-white border border-emerald-300 rounded-lg font-mono font-bold text-xs text-emerald-900 outline-none focus:border-emerald-500"
                />
              </div>

              <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
                <span className="text-amber-800 font-bold block text-[10px] uppercase">Fresh To-Manufacture</span>
                <span className="text-base font-black text-amber-900 font-mono">{toManufactureQty} Units</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Delivery Timeline (Days) *
                </label>
                <select
                  value={deliveryTimeline}
                  onChange={(e) => setDeliveryTimeline(Number(e.target.value))}
                  className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-semibold text-slate-800"
                >
                  <option value={0}>0 Days (Deliver TODAY)</option>
                  <option value={1}>1 Day (Deliver TOMORROW)</option>
                  <option value={2}>2 Days (Deliver Day After Tomorrow)</option>
                  <option value={3}>3 Days (Deliver in 3 Days)</option>
                  <option value={4}>4 Days (4 Days - Standard Factory SLA) [Default]</option>
                  <option value={5}>5 Days (Deliver in 5 Days)</option>
                  <option value={7}>7 Days (Deliver in 7 Days)</option>
                  <option value={10}>10 Days (Deliver in 10 Days)</option>
                </select>
              </div>

              <div className="flex items-center">
                <label className="flex items-center gap-2.5 p-2.5 bg-white rounded-xl border border-slate-200 cursor-pointer hover:bg-slate-100 transition-colors w-full mt-3">
                  <input
                    type="checkbox"
                    checked={emergencyProduction}
                    onChange={(e) => setEmergencyProduction(e.target.checked)}
                    className="rounded text-rose-600 focus:ring-rose-500 w-4 h-4 cursor-pointer"
                  />
                  <div>
                    <div className="font-bold text-rose-700 flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 text-rose-600" />
                      <span>Urgent / Emergency Priority</span>
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* SECTION 4: Accounting & Communication Options */}
          <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
            <span className="text-[10px] font-black uppercase text-slate-500 tracking-wider flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-600" />
              <span>4. Accounting & Communication Options</span>
            </span>

            <WhatsAppToggleCheckbox
              checked={sendWhatsapp}
              onChange={setSendWhatsapp}
              label="Send WhatsApp Notification"
            />

            <div className="flex flex-wrap gap-3 p-3 bg-white rounded-xl border border-slate-200">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={makePi}
                  onChange={(e) => setMakePi(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className="font-bold text-slate-900">Require Proforma Invoice (PI) from Accounting</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={generatePiHere}
                  onChange={(e) => {
                    setGeneratePiHere(e.target.checked);
                    if (e.target.checked) setMakePi(true);
                  }}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span className="font-bold text-emerald-800">Generate here</span>
              </label>
            </div>

            {makePi && (
              <div>
                <label className="font-bold text-slate-700 block mb-1">PI Special Instructions / Rates</label>
                <textarea
                  rows={2}
                  placeholder=""
                  value={piInstructions}
                  onChange={(e) => setPiInstructions(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-emerald-500"
                />
              </div>
            )}

            <div>
              <label className="font-bold text-slate-700 block mb-1">Factory Floor Assembly Instructions</label>
              <textarea
                rows={2}
                placeholder=""
                value={factoryInstructions}
                onChange={(e) => setFactoryInstructions(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 border border-slate-200 text-slate-700 font-bold rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-600 text-white font-black rounded-xl shadow-lg shadow-blue-500/20 hover:shadow-blue-500/40 active:scale-95 transition-all cursor-pointer disabled:opacity-50 flex items-center gap-2"
            >
              <Factory className="w-4 h-4" />
              <span>{submitting ? 'Submitting Order...' : 'Submit Direct Factory Order'}</span>
            </button>
          </div>
        </form>
      </div>
      </div>
      {piFlowTarget && (
        <GenerateHerePIFlow
          target={piFlowTarget}
          actorName={salesRepUser?.name || (isAdmin ? 'Administrator' : 'Order Creator')}
          onDismiss={() => setPiFlowTarget(null)}
        />
      )}
    </>
  );
};
