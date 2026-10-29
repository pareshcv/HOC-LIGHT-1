import React, { useState, useEffect } from 'react';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { Product, Customer } from '../types';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { useCatalogue } from '../context/CatalogueContext';
import { formatUniversalItemLine, normalizeSupplyType } from '../utils/universalOrderItemUtils';
import { 
  X, 
  Share2, 
  Search, 
  MessageSquare, 
  Copy, 
  Check, 
  ExternalLink, 
  Store, 
  User, 
  Phone, 
  MapPin, 
  Zap,
  Send,
  Sparkles,
  Package
} from 'lucide-react';

interface ShareProductModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
  selectedConfig?: {
    supplyMode?: string;
    supplyPrefix?: string;
    configSummary?: string;
    quantity?: number;
    instructions?: string;
  };
}

export const ShareProductModal: React.FC<ShareProductModalProps> = ({
  product,
  isOpen,
  onClose,
  selectedConfig
}) => {
  const { salesRepUser, currentUser, assignedRep } = useCustomerAuth();
  const { settings, isAdminAuthenticated, adminUser } = useCatalogue();

  const isAuthedAdmin = Boolean(
    isAdminAuthenticated || 
    adminUser || 
    (typeof window !== 'undefined' && localStorage.getItem('hoc_admin_token'))
  );

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customMobile, setCustomMobile] = useState('');
  const [customClientName, setCustomClientName] = useState('');
  const [copied, setCopied] = useState(false);
  const [sharedCustomerId, setSharedCustomerId] = useState<string | null>(null);
  const [logToCrm, setLogToCrm] = useState<boolean>(true);
  const [sendViaWhatsApp, setSendViaWhatsApp] = useState<boolean>(true);

  useEffect(() => {
    // Load customer directory if a sales representative or administrator is logged in
    if (isOpen && (salesRepUser || isAuthedAdmin)) {
      loadCustomers();
    }
  }, [isOpen, salesRepUser, isAuthedAdmin]);

  const loadCustomers = async () => {
    if (!salesRepUser && !isAuthedAdmin) return;
    setLoading(true);
    try {
      const url = isAuthedAdmin ? '/api/customers' : `/api/customers?salesRepId=${salesRepUser?.id}`;
      const res = await fetch(url);
      if (res.ok) {
        const data = await res.json();
        setCustomers(Array.isArray(data) ? data : []);
      }
    } catch (e) {
      console.error('Error fetching customers for share:', e);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen || !product) return null;

  const productUrl = `${window.location.origin}/#product/${product.slug}`;
  const senderName = salesRepUser 
    ? salesRepUser.name 
    : (isAuthedAdmin ? 'HOC Light Administration' : (currentUser ? currentUser.shopName : (settings.companyName || 'Lacto Enterprise & HOC Lighting')));

  const buildShareMessage = (_recipientName?: string, _shopName?: string) => {
    const supply = selectedConfig?.supplyPrefix || 'Finish';
    let config = selectedConfig?.configSummary || '';
    if (!config) {
      config = `${product.wattage ? `${product.wattage} • ` : ''}${product.name}`;
    }
    if (selectedConfig?.quantity && !/\bpcs|\bpiece/i.test(config)) {
      config = `${config} • ${selectedConfig.quantity} pcs`;
    }

    const msgLines = [
      `*Lacto Enterprise • HOC Lighting*`,
      `*Product Recommendation*`,
      ``,
      `Model ${product.modelNumber} | [${supply}] | ${config}`,
    ];
    if (selectedConfig?.instructions) {
      msgLines.push(``, `📝 *Instructions:* ${selectedConfig.instructions}`);
    }
    msgLines.push(
      ``,
      `🔗 *View Full Specifications & Blueprint Online:*`,
      productUrl
    );

    return msgLines.join('\n');
  };

  const handleShareToCustomer = async (customer: Customer) => {
    const cleanMobile = customer.mobile.replace(/[^0-9]/g, '');
    const message = buildShareMessage(customer.fullName, customer.shopName);
    const whatsappUrl = `https://wa.me/91${cleanMobile}?text=${encodeURIComponent(message)}`;
    
    setSharedCustomerId(customer.id);
    setTimeout(() => setSharedCustomerId(null), 3000);

    // If checkbox is checked, save enquiry into CRM Dashboard
    if (logToCrm) {
      try {
        await fetch('/api/crm/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerId: customer.id,
            customerName: customer.fullName,
            customerShopName: customer.shopName,
            customerMobile: customer.mobile,
            city: customer.city,
            salesRepId: salesRepUser?.id || customer.assignedSalesRepId,
            productId: product.id,
            productModel: product.modelNumber,
            productName: product.name,
            selectedVariant: `${selectedConfig?.supplyPrefix || 'Finish'}: ${selectedConfig?.configSummary || 'Catalog Specs'}`,
            quantity: Number(selectedConfig?.quantity) || 1,
            orderInstructions: selectedConfig?.instructions || undefined,
            items: [{
              id: `item-${Date.now()}-1`,
              modelNumber: product.modelNumber,
              productName: product.name,
              variant: `${selectedConfig?.supplyPrefix || 'Finish'}: ${selectedConfig?.configSummary || 'Catalog Specs'}`,
              quantity: Number(selectedConfig?.quantity) || 1,
              status: 'active'
            }],
            message: `Product Shared by ${senderName} with client ${customer.shopName} via WhatsApp${selectedConfig?.instructions ? ` · Instructions: ${selectedConfig.instructions}` : ''}`,
            source: 'Product Detail Share'
          })
        });
      } catch (e) {
        console.error('Failed to log shared inquiry to CRM:', e);
      }
    }

    if (sendViaWhatsApp) {
      void shareWhatsAppUrl(whatsappUrl, 'Share product inquiry');
    } else {
      alert('✓ Product inquiry created directly in CRM Sales Dashboard!');
    }
    onClose();
  };

  const handleShareCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMobile = customMobile.replace(/[^0-9]/g, '').slice(-10);
    if (cleanMobile.length !== 10) {
      alert('Please enter a valid 10-digit mobile number');
      return;
    }

    const message = buildShareMessage(customClientName || undefined);
    const whatsappUrl = `https://wa.me/91${cleanMobile}?text=${encodeURIComponent(message)}`;

    // If checkbox is checked, save lead into CRM Dashboard
    if (logToCrm) {
      try {
        await fetch('/api/crm/enquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            customerName: customClientName || `Prospect (+91 ${cleanMobile})`,
            customerShopName: customClientName ? `${customClientName} (Direct Client)` : `Direct Prospect (+91 ${cleanMobile})`,
            customerMobile: cleanMobile,
            salesRepId: salesRepUser?.id,
            productId: product.id,
            productModel: product.modelNumber,
            productName: product.name,
            selectedVariant: `${selectedConfig?.supplyPrefix || 'Finish'}: ${selectedConfig?.configSummary || 'Catalog Specs'}`,
            quantity: Number(selectedConfig?.quantity) || 1,
            orderInstructions: selectedConfig?.instructions || undefined,
            items: [{
              id: `item-${Date.now()}-1`,
              modelNumber: product.modelNumber,
              productName: product.name,
              variant: `${selectedConfig?.supplyPrefix || 'Finish'}: ${selectedConfig?.configSummary || 'Catalog Specs'}`,
              quantity: Number(selectedConfig?.quantity) || 1,
              status: 'active'
            }],
            message: `Product Shared by ${senderName} with new mobile ${cleanMobile}${selectedConfig?.instructions ? ` · Instructions: ${selectedConfig.instructions}` : ''}`,
            source: 'Product Detail Share (Direct Number)'
          })
        });
      } catch (e) {
        console.error('Failed to log custom shared inquiry to CRM:', e);
      }
    }

    if (sendViaWhatsApp) {
      void shareWhatsAppUrl(whatsappUrl, 'Share product inquiry');
    } else {
      alert('✓ Product inquiry created directly in CRM Sales Dashboard!');
    }
    onClose();
  };

  // Unified reliable sales rep contact info
  const repRawPhone = 
    assignedRep?.whatsappNumber || 
    assignedRep?.mobile || 
    currentUser?.assignedSalesRepWhatsApp || 
    currentUser?.assignedSalesRepMobile || 
    settings.whatsappNumber || 
    '9978771770';
  const cleanRepDigits = repRawPhone.replace(/[^0-9]/g, '').slice(-10);
  const repDisplayName = assignedRep?.name || currentUser?.assignedSalesRepName || 'Sales Desk';

  const handleCustomerInquiryToRep = () => {
    const shop = currentUser?.shopName || 'B2B Client';
    const city = currentUser?.city || 'Surat';
    const supply = normalizeSupplyType(selectedConfig?.supplyPrefix || 'Finish');
    const hasQty = Boolean(selectedConfig?.quantity && Number(selectedConfig.quantity) > 0);
    const cleanQty = hasQty ? Number(selectedConfig?.quantity) : '';

    const universalLine = formatUniversalItemLine(
      {
        modelNumber: product.modelNumber,
        productName: product.name,
        wattage: product.wattage,
        configSummary: selectedConfig?.configSummary,
        supplyType: supply,
        quantity: cleanQty,
        unit: 'PCS'
      },
      {
        index: 1,
        includeIndex: true,
        includeQuantity: hasQty
      }
    );

    const inquiryMsg = [
      `🏢 *Shop:* ${shop}`,
      `📍 *City:* ${city}`,
      universalLine,
      `🔗 *Link:* ${productUrl}`
    ].join('\n');

    const waUrl = `https://wa.me/91${cleanRepDigits}?text=${encodeURIComponent(inquiryMsg)}`;
    void shareWhatsAppUrl(waUrl, 'Share inquiry with sales representative');
  };

  const handleCopyText = () => {
    const message = buildShareMessage();
    navigator.clipboard.writeText(message);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const filteredCustomers = customers.filter(c => 
    c.shopName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.mobile.includes(searchQuery)
  );

  const isCustomerView = !!currentUser && !salesRepUser && !isAuthedAdmin;

  return (
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-150">
      <div 
        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full my-auto sm:my-0 overflow-hidden border border-slate-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        id="share-product-modal"
      >
        {/* Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm sm:text-base text-white">
                {isCustomerView ? 'Share Product or Inquire' : 'Share Product with Customer'}
              </h3>
              <p className="text-[11px] text-slate-300">
                {isCustomerView 
                  ? 'Contact your assigned sales representative or share with another dealer' 
                  : 'Send live model link and technical specifications directly via WhatsApp'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Product Snapshot Card */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center gap-3 shrink-0">
          {product.mainImage && product.mainImage.trim() ? (
            <img 
              src={product.mainImage.trim()} 
              alt={product.name} 
              className="w-14 h-14 rounded-xl bg-white border border-slate-200 object-contain p-1 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-white border border-slate-200 shrink-0 flex items-center justify-center text-slate-400">
              <Package className="w-6 h-6 stroke-[1.2]" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="px-2 py-0.5 bg-slate-900 text-amber-400 font-mono font-bold text-[10px] rounded">
                {product.modelNumber}
              </span>
              <span className="text-slate-500 text-[11px]">
                {product.categoryName}
              </span>
            </div>
            <h4 className="font-bold text-slate-900 text-sm truncate mt-0.5">
              {product.name}
            </h4>
            <p className="text-[11px] text-slate-500 truncate">
              {product.wattage ? `${product.wattage} • ` : ''}{product.shortDescription || product.description}
            </p>
          </div>

          <button
            onClick={handleCopyText}
            className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-lg border border-slate-200 flex items-center gap-1 shrink-0 transition-colors"
            title="Copy link & text"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {/* Selected Configuration Summary Strip */}
        {selectedConfig && (
          <div className="mx-4 sm:mx-5 mt-3 p-3 bg-amber-500/10 border border-amber-300 rounded-xl flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-extrabold text-slate-950 bg-amber-400 px-2 py-0.5 rounded text-[11px] shrink-0">
                {selectedConfig.supplyPrefix || 'Config'}
              </span>
              <span className="text-slate-800 font-semibold truncate">
                {selectedConfig.configSummary || 'Selected Attributes'}
              </span>
            </div>
            {selectedConfig.quantity && (
              <span className="font-mono font-bold text-slate-900 shrink-0 text-[11px] bg-white px-2 py-0.5 rounded border border-amber-300">
                {selectedConfig.quantity} pcs
              </span>
            )}
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* CUSTOMER VIEW: Only assigned sales rep contact and forwarding to friends */}
          {isCustomerView ? (
            <div className="space-y-4">
              {/* Option 1: Contact Assigned Sales Rep */}
              <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-amber-700" />
                    <span className="text-xs font-bold text-amber-950 uppercase tracking-wide">
                      Your Assigned Sales Representative
                    </span>
                  </div>
                  <span className="text-[10px] font-bold bg-amber-200/80 text-amber-900 px-2 py-0.5 rounded-full">
                    Direct Support
                  </span>
                </div>

                <div className="flex items-center justify-between bg-white rounded-xl p-3 border border-amber-200/60 shadow-2xs">
                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">
                      {repDisplayName}
                    </h4>
                    <p className="text-xs text-slate-600 font-mono mt-0.5">
                      +91 {cleanRepDigits}
                    </p>
                  </div>

                  <button
                    onClick={handleCustomerInquiryToRep}
                    className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                  >
                    <MessageSquare className="w-4 h-4 fill-white" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>

              {/* Option 2: Share with a Friend / Outside WhatsApp */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Share2 className="w-4 h-4 text-slate-700" />
                  <span className="text-xs font-bold text-slate-800">
                    Share with Trade Colleague or Friend via WhatsApp
                  </span>
                </div>

                <form onSubmit={handleShareCustom} className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                    <input
                      type="tel"
                      maxLength={10}
                      placeholder="Enter 10-digit WhatsApp number..."
                      value={customMobile}
                      onChange={(e) => setCustomMobile(e.target.value.replace(/[^0-9]/g, ''))}
                      className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={customMobile.length !== 10}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* SALES REP & ADMIN VIEW: Customer directory + search + CRM log toggle */
            <div className="space-y-4">
              {/* Option: Checkbox to toggle whether to log to CRM */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5 shadow-2xs">
                <div className="flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="logToCrmCheckbox"
                    checked={logToCrm}
                    onChange={(e) => setLogToCrm(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-amber-600 rounded border-slate-300 focus:ring-amber-500 cursor-pointer shrink-0"
                  />
                  <label htmlFor="logToCrmCheckbox" className="text-xs text-slate-800 cursor-pointer select-none">
                    <span className="font-extrabold text-slate-950 block">
                      Send to CRM Dashboard
                    </span>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      {logToCrm 
                        ? '✅ Automatically records inquiry lead in CRM sales dashboard.' 
                        : '⚪ Direct WhatsApp message only (bypass CRM logging).'}
                    </span>
                  </label>
                </div>

                <div className="pt-2 border-t border-amber-200/60 flex items-start gap-2.5">
                  <input
                    type="checkbox"
                    id="modalSendViaWhatsAppCheckbox"
                    checked={sendViaWhatsApp}
                    onChange={(e) => setSendViaWhatsApp(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer shrink-0"
                  />
                  <label htmlFor="modalSendViaWhatsAppCheckbox" className="text-xs text-slate-800 cursor-pointer select-none">
                    <span className="font-bold text-slate-900 block flex items-center gap-1.5">
                      <MessageSquare className="w-3.5 h-3.5 text-emerald-600" />
                      Send WhatsApp Message
                    </span>
                    <span className="text-[11px] text-slate-600 block mt-0.5">
                      {sendViaWhatsApp
                        ? 'Checked: Opens WhatsApp conversation with client.'
                        : 'Unchecked: Creates inquiry in CRM without opening WhatsApp.'}
                    </span>
                  </label>
                </div>
              </div>

              {/* Quick Share to Any Number */}
              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="text-xs font-bold text-slate-800">
                  Quick Share to Any Client Mobile / Prospect
                </div>
                <form onSubmit={handleShareCustom} className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      placeholder="Client / Shop Name (Optional)..."
                      value={customClientName}
                      onChange={(e) => setCustomClientName(e.target.value)}
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-amber-500 bg-white"
                    />
                    <div className="relative flex-1">
                      <Phone className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                      <input
                        type="tel"
                        maxLength={10}
                        placeholder="10-digit WhatsApp number..."
                        value={customMobile}
                        onChange={(e) => setCustomMobile(e.target.value.replace(/[^0-9]/g, ''))}
                        className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-emerald-500 font-mono bg-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={customMobile.length !== 10}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{logToCrm ? 'Share & Log to CRM' : 'Share on WhatsApp'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Customer Search Bar */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold text-slate-700">
                    Your Assigned Customers ({filteredCustomers.length})
                  </label>
                  {salesRepUser && (
                    <span className="text-[10px] text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded">
                      {salesRepUser.name} ({salesRepUser.city})
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search by shop name, contact, mobile, or city..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-1 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Customer List */}
              <div className="space-y-2">
                {loading ? (
                  <div className="text-center py-8 text-xs text-slate-400">
                    Loading your assigned customers...
                  </div>
                ) : filteredCustomers.length === 0 ? (
                  <div className="text-center py-8 text-xs text-slate-400 space-y-1">
                    <p>No assigned customers found matching "{searchQuery}".</p>
                    <p className="text-[11px] text-slate-500">
                      Use the quick number input above to share with any client directly.
                    </p>
                  </div>
                ) : (
                  filteredCustomers.map((cust) => {
                    const isSent = sharedCustomerId === cust.id;
                    return (
                      <div
                        key={cust.id}
                        className="p-3 bg-white hover:bg-amber-50/40 border border-slate-200 hover:border-amber-300 rounded-xl flex items-center justify-between gap-3 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Store className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <h5 className="font-bold text-xs text-slate-900 truncate">
                              {cust.shopName}
                            </h5>
                          </div>
                          <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                            <span>{cust.fullName}</span>
                            <span>•</span>
                            <span className="font-mono text-slate-600">+91 {cust.mobile}</span>
                            {cust.city && (
                              <>
                                <span>•</span>
                                <span className="text-slate-600">{cust.city}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <button
                          onClick={() => handleShareToCustomer(cust)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs shrink-0 cursor-pointer ${
                            isSent
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5 fill-current" />
                          <span>{isSent ? 'Sent!' : 'WhatsApp'}</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
