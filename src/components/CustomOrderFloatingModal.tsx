import React, { useState, useEffect } from 'react';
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
  Phone, 
  MapPin, 
  MessageSquare,
  Search,
  Check,
  Building,
  FileText,
  Clock,
  Plus,
  Trash2,
  Save,
  RotateCcw,
  ShoppingCart
} from 'lucide-react';

export interface OrderLineItem {
  id: string;
  itemType: 'Finish' | 'SKD';
  description: string;
  quantity: string;
  unit: string;
}

const DEFAULT_UNITS = [
  'Pcs',
  'Mtrs',
  'Kgs',
  'Ft',
  'Gms',
  'Sets',
  'Kits',
  'Boxes'
];

export const CustomOrderFloatingModal: React.FC = () => {
  const { 
    currentUser, 
    salesRepUser, 
    memberRole,
    role, 
    isAuthenticated, 
    isCustomerAuthenticated,
    isRepAuthenticated,
    isMemberAuthenticated,
    assignedRep,
    openAuthModal
  } = useCustomerAuth();
  const { isAdminAuthenticated, adminUser } = useCatalogue();
  const { addToWishlist, addMultipleToWishlist, openWishlist, wishlist } = useWishlist();

  // Check role authorization
  const isCustomerLoggedIn = Boolean(currentUser || role === 'customer' || isCustomerAuthenticated);
  const isRepLoggedIn = Boolean(salesRepUser || role === 'sales_rep' || memberRole === 'SALES_REPRESENTATIVE' || isRepAuthenticated || Boolean(localStorage.getItem('hoc_sales_rep_auth')) || Boolean(localStorage.getItem('hoc_rep_user')));
  const isAdminLoggedIn = Boolean(isAdminAuthenticated || adminUser || role === 'admin' || memberRole === 'MAIN_ADMIN' || Boolean(localStorage.getItem('hoc_admin_token')));
  const isAnyUserLoggedIn = isCustomerLoggedIn || isRepLoggedIn || isAdminLoggedIn || Boolean(isAuthenticated) || Boolean(isMemberAuthenticated);

  const [isOpen, setIsOpen] = useState(false);
  const [isCartMode, setIsCartMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Listen for open-custom-order-modal event from cart or other components
  useEffect(() => {
    const handleOpen = (e: any) => {
      const fromCart = e?.detail?.origin === 'cart';
      setIsCartMode(Boolean(fromCart));
      if (!isAnyUserLoggedIn) {
        openAuthModal?.('login');
      } else {
        setIsOpen(true);
      }
    };
    window.addEventListener('open-custom-order-modal', handleOpen);
    return () => {
      window.removeEventListener('open-custom-order-modal', handleOpen);
    };
  }, [isAnyUserLoggedIn, openAuthModal]);

  // Tabbed Order Lines (Sequence: Number -> Dropdown Finish/SKD -> Description -> Quantity -> Unit) - Default to 3 rows
  const initialCustomerRows: OrderLineItem[] = [
    { id: '1', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' },
    { id: '2', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' },
    { id: '3', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' }
  ];

  const initialRepRows: OrderLineItem[] = [
    { id: '1', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' },
    { id: '2', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' },
    { id: '3', itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' }
  ];

  const [orderRows, setOrderRows] = useState<OrderLineItem[]>(initialCustomerRows);
  const [shareInstructions, setShareInstructions] = useState('');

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
  const [unregisteredAddress, setUnregisteredAddress] = useState('');

  // Status & Rejection (Rep / Admin)
  const [orderStatus, setOrderStatus] = useState<'pending' | 'converted' | 'rejected'>('pending');
  const [rejectionReason, setRejectionReason] = useState('Stock Out / Ready Stock Unavailable');
  const [rejectionNotes, setRejectionNotes] = useState('');

  // Sales Rep Selection (for Admin)
  const [salesReps, setSalesReps] = useState<SalesRepresentative[]>([]);
  const [selectedRepId, setSelectedRepId] = useState<string>('');

  // Set default rows when opening based on role
  useEffect(() => {
    if (isOpen) {
      if (isCustomerLoggedIn) {
        setOrderRows(initialCustomerRows);
      } else {
        setOrderRows(initialRepRows);
        loadCrmData();
      }
    }
  }, [isOpen, isCustomerLoggedIn]);

  const loadCrmData = async () => {
    setLoading(true);
    try {
      const custUrl = isRepLoggedIn && salesRepUser?.id 
        ? `/api/customers?salesRepId=${salesRepUser.id}` 
        : '/api/customers';
      const custRes = await fetch(custUrl);
      if (custRes.ok) {
        const custData = await custRes.json();
        if (Array.isArray(custData)) {
          setCustomerList(custData);
          if (custData.length > 0 && !selectedCustomerId) {
            setSelectedCustomerId(custData[0].id);
          }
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
    } finally {
      setLoading(false);
    }
  };

  // Row Manipulation Helpers
  const handleRowChange = (id: string, field: keyof OrderLineItem, value: string) => {
    setOrderRows(prev => prev.map(row => (row.id === id ? { ...row, [field]: value } : row)));
  };

  const handleAddRow = () => {
    const newId = String(Date.now() + Math.random());
    setOrderRows(prev => [...prev, { id: newId, itemType: 'Finish', description: '', quantity: '', unit: 'Pcs' }]);
  };

  const handleRemoveRow = (id: string) => {
    if (orderRows.length <= 1) return;
    setOrderRows(prev => prev.filter(row => row.id !== id));
  };

  const resetForm = () => {
    setOrderRows(isCustomerLoggedIn ? initialCustomerRows : initialRepRows);
    setUnregisteredName('');
    setUnregisteredShop('');
    setUnregisteredMobile('');
    setUnregisteredCity('');
    setUnregisteredAddress('');
    setOrderStatus('pending');
    setRejectionReason('Stock Out / Ready Stock Unavailable');
    setRejectionNotes('');
    setShareInstructions('');
    setCustomerSearchQuery('');
    setIsSelectingCustomer(false);
    setSuccessMessage(null);
    setErrorMessage(null);
  };

  const handleClose = () => {
    setIsOpen(false);
    resetForm();
  };

  const selectedCustomer = customerList.find(c => c.id === selectedCustomerId);

  const filteredCustomers = customerList.filter(c => 
    c.shopName.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.fullName.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.city.toLowerCase().includes(customerSearchQuery.toLowerCase()) ||
    c.mobile.includes(customerSearchQuery)
  );

  // Compile formatted multi-row order string with numbering and Finish/SKD prefix
  const getCompiledOrderLines = () => {
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    return validRows.map((row, index) => {
      const type = row.itemType || 'Finish';
      const desc = row.description.trim();
      const qtyStr = row.quantity.trim() ? ` · ${row.quantity.trim()} ${row.unit || 'Pcs'}` : '';
      const hasPrefix = desc.toLowerCase().startsWith('finish') || desc.toLowerCase().startsWith('skd');
      const prefix = hasPrefix ? '' : `${type} `;
      return `${index + 1}. ${prefix}${desc}${qtyStr}`;
    }).join('\n');
  };

  // Submit Order / Inquiry
  const handleSubmit = async (openWhatsApp = true) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    const compiledLines = getCompiledOrderLines();
    if (!compiledLines) {
      setErrorMessage('Please enter at least one order line with product or specification details.');
      return;
    }

    if (isRepLoggedIn || isAdminLoggedIn) {
      if (clientType === 'unregistered') {
        const cleanDigits = unregisteredMobile.replace(/[^0-9]/g, '').slice(-10);
        if (!unregisteredShop.trim()) {
          setErrorMessage('Please enter Shop or Business Name.');
          return;
        }
        if (!unregisteredName.trim()) {
          setErrorMessage('Please enter Contact Person Name.');
          return;
        }
        if (cleanDigits.length !== 10) {
          setErrorMessage('Please enter a valid 10-digit mobile number.');
          return;
        }
      } else {
        if (!selectedCustomerId && customerList.length > 0) {
          setErrorMessage('Please select a registered customer from the list.');
          return;
        }
      }

      if (orderStatus === 'rejected' && !rejectionReason.trim()) {
        setErrorMessage('Please select a valid rejection reason.');
        return;
      }
    }

    setLoading(true);

    try {
      const validRows = orderRows.filter(r => r.description.trim().length > 0);
      const structuredItems = validRows.map((r, idx) => {
        const type = r.itemType || 'Finish';
        const desc = r.description.trim();
        const rawQty = parseInt(r.quantity.replace(/[^0-9]/g, ''), 10);
        const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
        const unit = r.unit?.trim() || 'Pcs';
        return {
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: true,
          itemType: type,
          modelNumber: type,
          productName: desc,
          variant: desc,
          description: desc,
          quantity: parsedQty,
          unit: unit,
          status: 'active'
        };
      });
      const totalOrderQty = structuredItems.reduce((acc, it) => acc + it.quantity, 0);

      const payload: any = {
        orderItemsText: compiledLines,
        items: structuredItems,
        inquiryItems: structuredItems,
        quantity: totalOrderQty,
        creatorRole: isCustomerLoggedIn ? 'customer' : (isRepLoggedIn ? 'sales_rep' : 'admin'),
        creatorName: isCustomerLoggedIn 
          ? currentUser?.fullName 
          : (isRepLoggedIn ? salesRepUser?.name : (adminUser?.name || 'Administrator')),
        status: isCustomerLoggedIn ? 'pending' : orderStatus,
        shareInstructions: shareInstructions.trim() || undefined,
        rejectionReason: orderStatus === 'rejected' ? rejectionReason : undefined,
        rejectionNotes: orderStatus === 'rejected' ? rejectionNotes : undefined
      };

      if (isCustomerLoggedIn) {
        payload.customerId = currentUser?.id;
        payload.customerName = currentUser?.fullName;
        payload.customerShopName = currentUser?.shopName;
        payload.customerMobile = currentUser?.mobile;
        payload.city = currentUser?.city;
        payload.salesRepId = currentUser?.assignedSalesRepId;
      } else {
        payload.salesRepId = isRepLoggedIn ? salesRepUser?.id : selectedRepId;

        if (clientType === 'existing' && selectedCustomer) {
          payload.customerId = selectedCustomer.id;
          payload.customerName = selectedCustomer.fullName;
          payload.customerShopName = selectedCustomer.shopName;
          payload.customerMobile = selectedCustomer.mobile;
          payload.city = selectedCustomer.city;
          payload.isUnregistered = false;
        } else {
          payload.isUnregistered = true;
          payload.customerName = unregisteredName.trim();
          payload.customerShopName = unregisteredShop.trim();
          payload.customerMobile = unregisteredMobile.replace(/[^0-9]/g, '').slice(-10);
          payload.city = unregisteredCity.trim() || 'Surat';
          payload.address = unregisteredAddress.trim() || undefined;
        }
      }

      const res = await fetch('/api/crm/custom-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!res.ok) {
        setErrorMessage(data.error || 'Failed to submit order. Please check inputs and try again.');
        setLoading(false);
        return;
      }

      setSuccessMessage('Custom order successfully recorded in CRM dashboard!');

      if (openWhatsApp && data.whatsappUrl) {
        window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
      }

      setTimeout(() => {
        handleClose();
      }, 1500);
    } catch (e: any) {
      console.error('Error submitting order:', e);
      setErrorMessage(e.message || 'Network error occurred while submitting order.');
    } finally {
      setLoading(false);
    }
  };

  // Add all valid custom order rows directly to Cart as separate rows (without merging or wiping existing items)
  const handleAddOrderToCart = () => {
    setErrorMessage(null);
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    if (validRows.length === 0) {
      setErrorMessage('Please enter at least one order line with product or specification details.');
      return;
    }

    // Determine how many custom items are already present in cart to sequence numbering
    const existingCustomCount = wishlist.filter(w => w.id?.startsWith('custom-') || w.categoryId === 'custom-factory-order').length;

    const itemsToAdd = validRows.map((row, idx) => {
      const rawQty = parseInt(row.quantity.replace(/[^0-9]/g, ''), 10);
      const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
      const cleanUnit = row.unit?.trim() || 'Pcs';
      const desc = row.description.trim();

      const rowType = row.itemType || 'Finish';
      const isSkd = rowType === 'SKD';
      const rowItemNumber = existingCustomCount + idx + 1;

      const timestamp = Date.now();
      const uniqueSuffix = Math.random().toString(36).substring(2, 8);
      const customProduct: Product = {
        id: `custom-${timestamp}-${rowItemNumber}-${uniqueSuffix}`,
        modelNumber: rowType,
        name: desc,
        categoryId: 'custom-factory-order',
        categoryName: 'Custom Factory Order',
        shortDescription: desc,
        slug: `custom-${timestamp}-${rowItemNumber}-${uniqueSuffix}`,
        mainImage: 'https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=500&auto=format&fit=crop&q=80',
        images: ['https://images.unsplash.com/photo-1513506003901-1e6a229e2d15?w=500&auto=format&fit=crop&q=80'],
        description: desc,
        status: 'active',
        featured: false,
        displayOrder: rowItemNumber,
        wattage: '',
        specifications: [],
        hasFinishedLight: true,
        hasSkdKit: true,
        hasHousingOnly: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      return {
        product: customProduct,
        options: {
          quantity: parsedQty,
          customUnit: cleanUnit,
          supplyMode: (isSkd ? 'skd' : 'finished') as 'skd' | 'finished',
          supplyPrefix: rowType,
          configSummary: desc,
          formattedLine: `${rowType} ${desc} · ${parsedQty} ${cleanUnit}`
        }
      };
    });

    addMultipleToWishlist(itemsToAdd);
    handleClose();
  };

  return (
    <>
      {/* 1. RECTANGULAR FLOATING BUTTON FOR LOGGED IN USERS */}
      {isAnyUserLoggedIn && (
        <div className="fixed bottom-20 sm:bottom-6 right-4 sm:right-6 z-40 flex items-center group">
          <button
            onClick={() => {
              setIsCartMode(false);
              setIsOpen(true);
            }}
            className="group flex items-center gap-3 px-4 sm:px-5 py-3 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs sm:text-sm rounded-2xl shadow-xl shadow-amber-500/30 hover:shadow-amber-500/50 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer border border-amber-300"
            aria-label="Place Custom Order"
            id="btn-place-custom-order"
          >
            <div className="w-8 h-8 rounded-xl bg-slate-950 text-amber-400 flex items-center justify-center shrink-0 shadow-xs">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div className="text-left">
              <div className="font-extrabold tracking-tight leading-none text-slate-950 flex items-center gap-1.5">
                <span>Place Custom Order</span>
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
              </div>
              <div className="text-[10px] font-bold text-slate-800 opacity-90 mt-0.5 leading-none">
                Unlisted Factory Models & SKD
              </div>
            </div>
          </button>
        </div>
      )}

      {/* 2. PLACE CUSTOM ORDER MODAL */}
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in duration-150">
          <div 
            className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-200 max-h-[92vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
            id="custom-order-modal"
          >
            {/* Modal Header */}
            <div className="bg-slate-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow-md shrink-0">
                  <PackagePlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-black text-sm sm:text-base text-white tracking-tight flex items-center gap-2">
                    <span>{isCartMode ? 'Add Custom Factory Items to Cart' : 'Place Custom Factory Order'}</span>
                    <span className="text-[10px] bg-amber-400/20 text-amber-400 px-2 py-0.5 rounded-full font-bold">
                      Extra Models & SKD
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {isCartMode 
                      ? 'Add unlisted factory models or custom SKD specs directly into your cart' 
                      : 'Order unlisted factory models, bulk SKD production, or special lighting requirements'}
                  </p>
                </div>
              </div>
              <button 
                onClick={handleClose}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-4 flex-1">
              
              {/* Success Notification */}
              {successMessage && (
                <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl flex items-center gap-2.5 text-xs font-bold animate-in fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* Error Notification */}
              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-300 text-red-900 rounded-2xl flex items-center gap-2.5 text-xs font-bold animate-in fade-in">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* ========================================================================= */}
              {/* SECTION A: SALES REP / ADMIN CLIENT SELECTION HEADER                     */}
              {/* ========================================================================= */}
              {!isCartMode && (isRepLoggedIn || isAdminLoggedIn) && (
                <div className="space-y-3 pb-2 border-b border-slate-100">
                  {/* Client Category Tabs */}
                  <div>
                    <label className="block text-xs font-bold text-slate-800 mb-1.5">
                      Select Client Type
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setClientType('existing');
                          setIsSelectingCustomer(false);
                        }}
                        className={`p-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          clientType === 'existing'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <Store className="w-3.5 h-3.5" />
                        <span>Existing Registered Customer</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setClientType('unregistered')}
                        className={`p-2.5 rounded-xl border text-xs font-extrabold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                          clientType === 'unregistered'
                            ? 'bg-amber-500 text-slate-950 border-amber-500 shadow-xs'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                        <span>Unregistered / Walk-in Client</span>
                      </button>
                    </div>
                  </div>

                  {/* 1. Existing Customer Selector (Clean card with Search + Direct Selection) */}
                  {clientType === 'existing' ? (
                    <div className="space-y-2">
                      {selectedCustomer && !isSelectingCustomer ? (
                        /* Selected Customer Display Card with Change Button */
                        <div className="p-3 bg-amber-50/70 border border-amber-300 rounded-2xl flex items-center justify-between gap-3 shadow-2xs">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <Store className="w-4 h-4 text-amber-700 shrink-0" />
                              <h4 className="font-extrabold text-sm text-slate-950 truncate">
                                {selectedCustomer.shopName}
                              </h4>
                              <span className="text-[10px] bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                                Active Client
                              </span>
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
                            className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-2xs"
                          >
                            Change Customer
                          </button>
                        </div>
                      ) : (
                        /* Search and Click to Select Customer */
                        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                          <div className="flex items-center justify-between">
                            <label className="text-xs font-bold text-slate-800">
                              Search and Click to Select Customer ({customerList.length})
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
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                            <input
                              type="text"
                              placeholder="Search by shop name, contact, mobile, or city..."
                              value={customerSearchQuery}
                              onChange={(e) => setCustomerSearchQuery(e.target.value)}
                              className="w-full pl-9 pr-3 py-2 bg-white text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-amber-500"
                              autoFocus
                            />
                          </div>

                          {/* Customer Results List */}
                          <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                            {filteredCustomers.length === 0 ? (
                              <div className="text-center py-4 text-xs text-slate-400">
                                No registered customers found matching "{customerSearchQuery}"
                              </div>
                            ) : (
                              filteredCustomers.map(cust => {
                                const isSelected = cust.id === selectedCustomerId;
                                return (
                                  <div
                                    key={cust.id}
                                    onClick={() => {
                                      setSelectedCustomerId(cust.id);
                                      setIsSelectingCustomer(false);
                                    }}
                                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition-all cursor-pointer ${
                                      isSelected
                                        ? 'bg-amber-100 border-amber-400 text-slate-950 font-bold'
                                        : 'bg-white hover:bg-amber-50/50 border-slate-200 text-slate-800'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="font-bold truncate">{cust.shopName}</div>
                                      <div className="text-[11px] text-slate-500 mt-0.5">
                                        {cust.fullName} • +91 {cust.mobile} {cust.city ? `• ${cust.city}` : ''}
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      className={`px-2.5 py-1 rounded-lg text-xs font-bold shrink-0 ${
                                        isSelected ? 'bg-amber-500 text-slate-950' : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {isSelected ? 'Selected' : 'Pick'}
                                    </button>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* 2. Unregistered / Direct Walk-in Client Fields */
                    <div className="p-3.5 bg-amber-50/60 border border-amber-200 rounded-2xl space-y-2.5">
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-amber-700" />
                        <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                          Unregistered / Walk-in Client Details
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Shop / Business Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={unregisteredShop}
                            onChange={(e) => setUnregisteredShop(e.target.value)}
                            placeholder="e.g. Royal Electrical Traders"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            Client / Contact Person Name <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={unregisteredName}
                            onChange={(e) => setUnregisteredName(e.target.value)}
                            placeholder="e.g. Ramesh Patel"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-500"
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
                            placeholder="98XXXXXXXX"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono focus:ring-1 focus:ring-amber-500"
                          />
                        </div>

                        <div>
                          <label className="block font-bold text-slate-700 mb-1">
                            City / Market Area <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            value={unregisteredCity}
                            onChange={(e) => setUnregisteredCity(e.target.value)}
                            placeholder="e.g. Surat / Ring Road"
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-500"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block font-bold text-slate-700 mb-1 text-xs">
                          Complete Address / Landmark (Optional)
                        </label>
                        <input
                          type="text"
                          value={unregisteredAddress}
                          onChange={(e) => setUnregisteredAddress(e.target.value)}
                          placeholder="Shop No, Industrial Estate, Road..."
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs focus:ring-1 focus:ring-amber-500"
                        />
                      </div>
                    </div>
                  )}

                  {/* Admin: Sales Rep Assignment Picker */}
                  {isAdminLoggedIn && salesReps.length > 0 && (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                      <label className="font-bold text-slate-800">
                        Assign to Sales Representative
                      </label>
                      <select
                        value={selectedRepId}
                        onChange={(e) => setSelectedRepId(e.target.value)}
                        className="w-full p-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-900"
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

              {/* ========================================================================= */}
              {/* SECTION B: MULTI-ROW ITEMIZED ORDER LINES (TABLE LAYOUT)                  */}
              {/* ========================================================================= */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-black text-slate-900 uppercase tracking-wider">
                    Order Lines & Item Specifications <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Row-by-row specification with quantity & unit
                  </span>
                </div>

                {/* Table Header */}
                <div className="hidden sm:grid sm:grid-cols-12 gap-2 px-2 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <div className="col-span-1 text-center">#</div>
                  <div className="col-span-2">Type</div>
                  <div className="col-span-5">Product Details & Specifications</div>
                  <div className="col-span-2 text-center">Quantity</div>
                  <div className="col-span-2 text-center">Unit</div>
                </div>

                {/* Rows List */}
                <div className="space-y-2">
                  {orderRows.map((row, idx) => (
                    <div 
                      key={row.id}
                      className="p-2 sm:p-1.5 bg-slate-50/80 hover:bg-slate-100/70 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2 transition-colors"
                    >
                      {/* 1. Row Number Badge */}
                      <div className="flex items-center justify-between sm:justify-center w-full sm:w-8 shrink-0">
                        <span className="w-6 h-6 rounded-lg bg-slate-900 text-amber-400 font-mono font-bold text-xs flex items-center justify-center">
                          {idx + 1}
                        </span>
                        {/* Mobile Delete Button */}
                        {orderRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            className="sm:hidden p-1 text-slate-400 hover:text-red-500 transition-colors"
                            title="Delete row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>

                      {/* 2. Type Dropdown: Finish or SKD (Default: Finish) */}
                      <div className="w-full sm:w-28 shrink-0">
                        <select
                          value={row.itemType || 'Finish'}
                          onChange={(e) => handleRowChange(row.id, 'itemType', e.target.value as 'Finish' | 'SKD')}
                          className="w-full px-2.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500 cursor-pointer shadow-2xs"
                          title="Select Finish or SKD"
                        >
                          <option value="Finish">Finish</option>
                          <option value="SKD">SKD</option>
                        </select>
                      </div>

                      {/* 3. Order Line Description */}
                      <div className="flex-1 min-w-0">
                        <input
                          type="text"
                          value={row.description}
                          onChange={(e) => handleRowChange(row.id, 'description', e.target.value)}
                          placeholder={`Order Line ${idx + 1}: Description / specifications...`}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium"
                        />
                      </div>

                      {/* Compact Controls: Quantity & Unit */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        {/* 4. Quantity */}
                        <div className="w-24 sm:w-20">
                          <input
                            type="text"
                            value={row.quantity}
                            onChange={(e) => handleRowChange(row.id, 'quantity', e.target.value)}
                            placeholder="Qty"
                            className="w-full px-2.5 py-2 text-center bg-white border border-slate-300 rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500"
                          />
                        </div>

                        {/* 5. Unit Dropdown */}
                        <div className="w-24 sm:w-22">
                          <select
                            value={row.unit}
                            onChange={(e) => handleRowChange(row.id, 'unit', e.target.value)}
                            className="w-full px-2 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-amber-500 cursor-pointer"
                          >
                            {DEFAULT_UNITS.map(u => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </div>

                        {/* Desktop Delete Row Button */}
                        {orderRows.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRow(row.id)}
                            className="hidden sm:flex p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors cursor-pointer shrink-0"
                            title="Delete this row"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* + Add Row Link */}
                <div className="pt-1 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={handleAddRow}
                    className="inline-flex items-center gap-1.5 text-xs font-extrabold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 px-3 py-1.5 rounded-xl border border-amber-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Add More Row</span>
                  </button>

                  <span className="text-[11px] text-slate-500">
                    {orderRows.filter(r => r.description.trim()).length} of {orderRows.length} items filled
                  </span>
                </div>

                {/* Share Instructions / Special Production Notes (Removed in Cart Mode as requested) */}
                {!isCartMode && (
                  <div className="mt-3 p-3 bg-amber-50/70 border border-amber-200/90 rounded-2xl space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-amber-700" />
                        <span>Order Instructions</span>
                      </label>
                      <span className="text-[10px] text-amber-700 font-semibold">Optional</span>
                    </div>
                    <textarea
                      value={shareInstructions}
                      onChange={(e) => setShareInstructions(e.target.value)}
                      placeholder="Add specific factory production notes, packaging preferences, preferred transport (e.g. Maruti Courier LR), or urgent dispatch instructions..."
                      rows={2}
                      className="w-full px-3 py-2 bg-white border border-amber-200 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:ring-1 focus:ring-amber-500 outline-none resize-none transition-all shadow-2xs"
                    />
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* SECTION C: SALES REP / ADMIN STATUS SETTING & REJECTION REASON           */}
              {/* ========================================================================= */}
              {!isCartMode && (isRepLoggedIn || isAdminLoggedIn) && (
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 pt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-slate-900">
                      Initial Order Status
                    </label>
                    <span className="text-[10px] text-slate-500">
                      Record directly as Converted, In Progress, or Rejected
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setOrderStatus('pending')}
                      className={`p-2 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        orderStatus === 'pending'
                          ? 'bg-amber-100 text-amber-900 border-amber-400 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5 text-amber-600" />
                      <span>In Progress</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrderStatus('converted')}
                      className={`p-2 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        orderStatus === 'converted'
                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Won (Converted)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrderStatus('rejected')}
                      className={`p-2 rounded-xl border font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        orderStatus === 'rejected'
                          ? 'bg-red-600 text-white border-red-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Rejected / Lost</span>
                    </button>
                  </div>

                  {/* Mandatory Rejection Reason Dropdown (if Rejected) */}
                  {orderStatus === 'rejected' && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-xl space-y-2 text-xs animate-in fade-in">
                      <label className="font-extrabold text-red-900 block">
                        Reason for Rejection <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                        className="w-full p-2 bg-white border border-red-300 rounded-xl text-xs font-semibold text-slate-900 focus:outline-hidden"
                      >
                        <option value="Stock Out / Ready Stock Unavailable">Stock Out / Ready Stock Unavailable</option>
                        <option value="Product / Specification Mismatch">Product / Specification Mismatch</option>
                        <option value="Size / Dimension Mismatch">Size / Dimension Mismatch</option>
                        <option value="Price / Budget Mismatch">Price / Budget Mismatch</option>
                        <option value="Delivery Lead Time Too Long">Delivery Lead Time Too Long</option>
                        <option value="Client Cancelled / Postponed">Client Cancelled / Postponed</option>
                        <option value="Other Reason">Other Reason</option>
                      </select>

                      <input
                        type="text"
                        value={rejectionNotes}
                        onChange={(e) => setRejectionNotes(e.target.value)}
                        placeholder="Specific notes or remarks explaining why this order was rejected..."
                        className="w-full px-3 py-2 bg-white border border-red-200 rounded-xl text-xs focus:ring-1 focus:ring-red-400"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================================= */}
              {/* SECTION D: SUBMIT ACTION BUTTONS                                         */}
              {/* ========================================================================= */}
              <div className="pt-2">
                {isCartMode ? (
                  /* Cart Mode: Add Your Order to Cart Button */
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={loading || orderRows.every(r => !r.description.trim())}
                      onClick={handleAddOrderToCart}
                      className="w-full py-3.5 px-6 bg-gradient-to-r from-blue-600 via-blue-500 to-blue-600 hover:from-blue-500 hover:to-blue-400 text-white font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-lg active:scale-98 transition-all cursor-pointer disabled:opacity-50"
                      id="btn-modal-add-to-cart"
                    >
                      <ShoppingCart className="w-5 h-5 text-white" />
                      <span>Add Your Order to Cart</span>
                    </button>
                    <p className="text-[11px] text-slate-500 text-center">
                      All item lines will be added directly into your cart alongside any existing items.
                    </p>
                  </div>
                ) : isCustomerLoggedIn ? (
                  /* Customer Submit Button */
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={loading || orderRows.every(r => !r.description.trim())}
                      onClick={() => handleSubmit(true)}
                      className="w-full py-3.5 px-6 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-lg active:scale-98 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <MessageSquare className="w-4 h-4 fill-slate-950" />
                      <span>{loading ? 'Submitting Order...' : 'Send Inquiry to Sales Representative (WhatsApp & CRM)'}</span>
                    </button>
                    <p className="text-[11px] text-slate-500 text-center">
                      Submitting will automatically log the order items in your sales representative's dashboard and forward via WhatsApp.
                    </p>
                  </div>
                ) : (
                  /* Sales Rep / Admin Dual Action Buttons */
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={loading || orderRows.every(r => !r.description.trim())}
                      onClick={() => handleSubmit(false)}
                      className="py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                    >
                      <Save className="w-4 h-4 text-amber-400" />
                      <span>{loading ? 'Saving...' : 'Save to CRM Dashboard Only'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={loading || orderRows.every(r => !r.description.trim())}
                      onClick={() => handleSubmit(true)}
                      className="py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md disabled:opacity-50"
                    >
                      <MessageSquare className="w-4 h-4 fill-white" />
                      <span>{loading ? 'Submitting...' : 'Save & Open on WhatsApp'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
