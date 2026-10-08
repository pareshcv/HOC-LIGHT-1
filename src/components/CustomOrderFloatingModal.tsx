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
  ShoppingCart,
  AlertTriangle,
  Lock,
  Factory
} from 'lucide-react';
import { DirectFactoryOrderModal } from './DirectFactoryOrderModal';

export interface OrderLineItem {
  id: string;
  description: string;
  quantity: string;
  unit: string;
}

const DEFAULT_UNITS = [
  'PCS',
  'MTR',
  'FT',
  'KG',
  'GM',
  'SET',
  'BOX'
];

export const CustomOrderFloatingModal: React.FC = () => {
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
  const { addToWishlist, addMultipleToWishlist, openWishlist, wishlist } = useWishlist();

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

  const [isOpen, setIsOpen] = useState(false);
  const [isDirectFactoryOrderOpen, setIsDirectFactoryOrderOpen] = useState(false);
  const [isCartMode, setIsCartMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Dynamic permission states for sales rep
  const [repPermissions, setRepPermissions] = useState<{ canPlaceDirectFactoryOrder?: boolean; canPlaceCustomOrder?: boolean }>({
    canPlaceDirectFactoryOrder: Boolean(effectiveSalesRepUser?.canPlaceDirectFactoryOrder || memberUser?.canPlaceDirectFactoryOrder),
    canPlaceCustomOrder: effectiveSalesRepUser?.canPlaceCustomOrder !== undefined 
      ? Boolean(effectiveSalesRepUser.canPlaceCustomOrder) 
      : (memberUser?.canPlaceCustomOrder !== undefined ? Boolean(memberUser.canPlaceCustomOrder) : true)
  });

  useEffect(() => {
    const rep = effectiveSalesRepUser || memberUser;
    if (rep) {
      setRepPermissions({
        canPlaceDirectFactoryOrder: Boolean(rep.canPlaceDirectFactoryOrder),
        canPlaceCustomOrder: rep.canPlaceCustomOrder !== undefined ? Boolean(rep.canPlaceCustomOrder) : true
      });
      fetch('/api/sales-reps')
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) {
            const found = data.find((r: any) => 
              (rep.id && (r.id === rep.id || r.employeeId === (rep as any).employeeId || r.employeeId === (rep as any).memberId)) || 
              (rep.mobile && r.mobile === rep.mobile)
            );
            if (found) {
              setRepPermissions({
                canPlaceDirectFactoryOrder: Boolean(found.canPlaceDirectFactoryOrder),
                canPlaceCustomOrder: found.canPlaceCustomOrder !== undefined ? Boolean(found.canPlaceCustomOrder) : true
              });
            }
          }
        })
        .catch(() => {});
    }
  }, [salesRepUser, memberUser]);

  // Place Custom Order button visibility:
  const canPlaceCustomOrder = isCustomerLoggedIn || isAdminLoggedIn || (isRepLoggedIn && repPermissions.canPlaceCustomOrder);

  // Direct Factory Order button visibility:
  // Strictly visible ONLY for authorized Sales Representatives (and Admin)
  const canShowDirectFactoryOrder = Boolean(
    (isRepLoggedIn && (repPermissions.canPlaceDirectFactoryOrder || effectiveSalesRepUser?.canPlaceDirectFactoryOrder || memberUser?.canPlaceDirectFactoryOrder)) ||
    isAdminLoggedIn
  );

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
    { id: '1', description: '', quantity: '', unit: 'PCS' },
    { id: '2', description: '', quantity: '', unit: 'PCS' },
    { id: '3', description: '', quantity: '', unit: 'PCS' }
  ];

  const initialRepRows: OrderLineItem[] = [
    { id: '1', description: '', quantity: '', unit: 'PCS' },
    { id: '2', description: '', quantity: '', unit: 'PCS' },
    { id: '3', description: '', quantity: '', unit: 'PCS' }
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

  // Inquiry PI Checkbox & Instructions
  const [inquiryPiRequired, setInquiryPiRequired] = useState(false);
  const [inquiryPiInstructions, setInquiryPiInstructions] = useState('');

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
    setOrderRows(prev => [...prev, { id: newId, description: '', quantity: '', unit: 'PCS' }]);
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
    setShareInstructions('');
    setInquiryPiRequired(false);
    setInquiryPiInstructions('');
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

  // Compile formatted multi-row order string with numbering
  const getCompiledOrderLines = () => {
    const validRows = orderRows.filter(r => r.description.trim().length > 0);
    return validRows.map((row, index) => {
      const desc = row.description.trim();
      const qty = row.quantity.trim();
      const unit = row.unit || 'PCS';
      const qtyStr = qty ? ` · ${qty}${unit}` : '';
      return `${index + 1}. ${desc}${qtyStr}`;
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
    }

    setLoading(true);

    try {
      const validRows = orderRows.filter(r => r.description.trim().length > 0);
      const structuredItems = validRows.map((r, idx) => {
        const desc = r.description.trim();
        const rawQty = parseInt(r.quantity.replace(/[^0-9]/g, ''), 10);
        const parsedQty = !isNaN(rawQty) && rawQty > 0 ? rawQty : 1;
        const unit = r.unit?.trim() || 'PCS';
        return {
          id: `item-${Date.now()}-${idx + 1}`,
          isCustom: true,
          itemType: 'Finish',
          modelNumber: 'Custom',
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
        status: 'pending',
        shareInstructions: shareInstructions.trim() || undefined,
        inquiryPiRequired,
        inquiryPiInstructions: inquiryPiRequired ? inquiryPiInstructions.trim() : undefined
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
      const cleanUnit = row.unit?.trim() || 'PCS';
      const desc = row.description.trim();

      const rowItemNumber = existingCustomCount + idx + 1;

      const timestamp = Date.now();
      const uniqueSuffix = Math.random().toString(36).substring(2, 8);
      const customProduct: Product = {
        id: `custom-${timestamp}-${rowItemNumber}-${uniqueSuffix}`,
        modelNumber: 'Custom',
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
          supplyMode: 'finished' as 'skd' | 'finished',
          supplyPrefix: 'Finish',
          configSummary: desc,
          formattedLine: `${desc} · ${parsedQty}${cleanUnit}`
        }
      };
    });

    addMultipleToWishlist(itemsToAdd);
    handleClose();
  };

  return (
    <>
      {/* 1. COMPACT FLOATING ACTION BUTTONS (BOTTOM RIGHT) */}
      {isAnyUserLoggedIn && (canPlaceCustomOrder || canShowDirectFactoryOrder) && (
        <div className="fixed bottom-20 sm:bottom-6 right-3 sm:right-6 z-40 flex flex-col items-end gap-2 group">
          {/* Button 1: Place Custom Order (Amber / Yellow - Slim Compact Capsule) */}
          {canPlaceCustomOrder && (
            <button
              onClick={() => {
                setIsCartMode(false);
                setIsOpen(true);
              }}
              className="flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 hover:shadow-amber-500/40 hover:scale-102 active:scale-98 transition-all duration-150 cursor-pointer border border-amber-300 shrink-0"
              aria-label="Place Custom Order"
              id="btn-place-custom-order"
            >
              <PackagePlus className="w-4 h-4 text-slate-950 shrink-0" />
              <span className="whitespace-nowrap tracking-tight font-extrabold text-[11px] sm:text-xs">
                Place Custom Order
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-pulse shrink-0 ml-0.5" />
            </button>
          )}

          {/* Button 2: Direct Factory Order (Blue - Matching Size Capsule - Strictly Sales Reps Only) */}
          {canShowDirectFactoryOrder && (
            <button
              onClick={() => setIsDirectFactoryOrderOpen(true)}
              className="flex items-center gap-2 px-3 py-1.5 sm:px-3.5 sm:py-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 text-white font-black text-xs rounded-xl shadow-lg shadow-blue-500/25 hover:shadow-blue-500/45 hover:scale-102 active:scale-98 transition-all duration-150 cursor-pointer border border-blue-400/40 shrink-0"
              aria-label="Direct Factory Order"
              id="btn-direct-factory-order"
            >
              <Factory className="w-4 h-4 text-blue-200 shrink-0" />
              <span className="whitespace-nowrap tracking-tight font-extrabold text-[11px] sm:text-xs">
                Direct Factory Order
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0 ml-0.5" />
            </button>
          )}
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

              {/* Inactive Sales Representative Ordering Freeze Notice */}
              {isOrderingBlockedDueToRep && (
                <div className="p-3.5 bg-amber-500/10 border border-amber-500/40 text-amber-950 rounded-2xl flex items-start gap-2.5 text-xs font-semibold animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <span className="font-extrabold text-amber-900 block">Ordering Temporarily Paused</span>
                    <span className="text-[11px] text-slate-600 leading-relaxed block">
                      Your account is assigned to Sales Representative <strong>{assignedRep?.name || 'Representative'}</strong>, whose account is currently inactive. You can continue viewing products, but custom factory order placement is temporarily held. Please contact our factory administration.
                    </span>
                    <a
                      href={`https://wa.me/917990101414?text=${encodeURIComponent(`Hello Admin, my assigned sales representative (${assignedRep?.name || 'Representative'}) is inactive. Please assist with my custom order for ${currentUser?.shopName || 'Shop'}.`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] rounded-lg mt-1"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Contact Factory Admin on WhatsApp</span>
                    </a>
                  </div>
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
                  <div className="col-span-7">Product Details & Specifications</div>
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

                      {/* 2. Order Line Description */}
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

                {/* Estimate PI Checkbox for Customer / Rep / Admin */}
                {!isCartMode && (
                  <div className="mt-3 p-3 bg-blue-50/80 border border-blue-200 rounded-2xl space-y-2 shadow-2xs">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inquiryPiRequired}
                        onChange={(e) => setInquiryPiRequired(e.target.checked)}
                        className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300 cursor-pointer"
                      />
                      <div>
                        <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-blue-600" />
                          Request Estimate PI / Commercial Proforma Invoice from Accounting
                        </span>
                        <span className="text-[11px] text-slate-600 block mt-0.5">
                          Checked: Sends inquiry to Accounting "Inquiry PI Pending" & Sales Rep "New Inquiry". Inquiry is locked in Contacted until Account shares PI and it is verified.
                        </span>
                      </div>
                    </label>
                    {inquiryPiRequired && (
                      <input
                        type="text"
                        value={inquiryPiInstructions}
                        onChange={(e) => setInquiryPiInstructions(e.target.value)}
                        placeholder="Optional PI instructions: custom rates per model, advance payment terms, or GST notes..."
                        className="w-full px-3 py-1.5 bg-white border border-blue-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    )}
                  </div>
                )}
              </div>

              {/* ========================================================================= */}
              {/* SECTION D: SUBMIT ACTION BUTTONS                                         */}
              {/* ========================================================================= */}
              <div className="pt-2">
                {isCartMode ? (
                  /* Cart Mode: Add Your Order to Cart Button */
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
                    <p className="text-[11px] text-slate-500 text-center">
                      {isOrderingBlockedDueToRep 
                        ? 'Order items cannot be added while representative is inactive.' 
                        : 'All item lines will be added directly into your cart alongside any existing items.'}
                    </p>
                  </div>
                ) : isCustomerLoggedIn ? (
                  /* Customer Submit Button */
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={isOrderingBlockedDueToRep || loading || orderRows.every(r => !r.description.trim())}
                      onClick={() => handleSubmit(true)}
                      className={`w-full py-3.5 px-6 font-black text-sm rounded-2xl flex items-center justify-center gap-2.5 shadow-lg transition-all ${
                        isOrderingBlockedDueToRep
                          ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed shadow-none'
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
                          <span>{loading ? 'Submitting Order...' : 'Send Inquiry to Sales Representative (WhatsApp & CRM)'}</span>
                        </>
                      )}
                    </button>
                    <p className="text-[11px] text-slate-500 text-center">
                      {isOrderingBlockedDueToRep
                        ? 'Ordering is locked because your assigned sales representative is inactive.'
                        : 'Submitting will automatically log the order items in your sales representative\'s dashboard and forward via WhatsApp.'}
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

      {/* 3. DIRECT FACTORY ORDER MODAL (EXCLUSIVE FOR AUTHORIZED SALES REPS) */}
      {isDirectFactoryOrderOpen && (
        <DirectFactoryOrderModal
          isOpen={isDirectFactoryOrderOpen}
          onClose={() => setIsDirectFactoryOrderOpen(false)}
          salesRepUser={effectiveSalesRepUser}
          isAdmin={isAdminLoggedIn}
        />
      )}
    </>
  );
};
