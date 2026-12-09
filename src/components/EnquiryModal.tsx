import React, { useState, useEffect } from 'react';
import { IndiaLocationFields } from './common/IndiaLocationFields';
import { shareWhatsAppUrl } from '../utils/universalShare';
import { useCatalogue } from '../context/CatalogueContext';
import { useCustomerAuth } from '../context/CustomerAuthContext';
import { X, MessageSquare, Send, CheckCircle2, Phone, Mail, Building, MapPin, Hash, FileText, Box } from 'lucide-react';
import {
  formatUniversalItemLine,
  normalizeSupplyType,
  tryNormalizeSupplyType,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys
} from '../utils/universalOrderItemUtils';
import { getDefaultOrderUnit } from '../utils/orderItemUnits';

import { WhatsAppToggleCheckbox } from './common/WhatsAppToggleCheckbox';

export const EnquiryModal: React.FC = () => {
  const { 
    isEnquiryModalOpen, 
    closeEnquiryModal, 
    selectedEnquiryProduct, 
    selectedVariantText, 
    products,
    settings,
    recordEnquiry 
  } = useCatalogue();

  const { currentUser, assignedRep } = useCustomerAuth();

  const [sendWhatsapp, setSendWhatsapp] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [name, setName] = useState(currentUser?.fullName || '');
  const [phone, setPhone] = useState(currentUser?.mobile || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [company, setCompany] = useState(currentUser?.shopName || '');
  const [city, setCity] = useState(currentUser?.city || '');
  const [state, setState] = useState(currentUser?.state || '');
  const [quantity, setQuantity] = useState('');
  const [message, setMessage] = useState('');
  const [selectedVariant, setSelectedVariant] = useState(selectedVariantText || '');
  const [orderUnit, setOrderUnit] = useState('Pcs');
  const [inquiryPiRequired, setInquiryPiRequired] = useState(false);
  const [inquiryPiInstructions, setInquiryPiInstructions] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const currentProduct = products.find(p => p.id === selectedProductId) || selectedEnquiryProduct || null;

  useEffect(() => {
    if (currentUser) {
      setName(currentUser.fullName);
      setPhone(currentUser.mobile);
      setEmail(currentUser.email);
      setCompany(currentUser.shopName);
      setCity(currentUser.city);
      setState(currentUser.state || '');
    }
  }, [currentUser]);

  useEffect(() => {
    if (selectedEnquiryProduct) {
      setSelectedProductId(selectedEnquiryProduct.id);
    } else {
      setSelectedProductId('');
    }
  }, [selectedEnquiryProduct, isEnquiryModalOpen]);

  useEffect(() => {
    if (selectedVariantText) {
      setSelectedVariant(selectedVariantText);
      const matchQty = selectedVariantText.match(/(\d+)\s*(pieces|units|pcs)/i);
      if (matchQty) {
        setQuantity(matchQty[1]);
      }
    }
  }, [selectedVariantText, isEnquiryModalOpen]);

  useEffect(() => {
    const rawType = currentProduct?.categoryName || selectedVariant;
    const supplyType = tryNormalizeSupplyType(rawType) || (selectedVariant.toLowerCase().includes('housing') ? 'Housing' : 'Finish');
    const query = (selectedVariant || currentProduct?.name || '').trim();
    setOrderUnit(getDefaultOrderUnit(supplyType, query));
    if (!isEnquiryModalOpen || !currentUser?.id || query.length < 2) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ supplyType, q: query });
    fetch(`/api/crm/order-item-suggestions?${params.toString()}`, { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(payload => {
        const match = Array.isArray(payload?.suggestions)
          ? payload.suggestions.find((item: any) => String(item?.value || '').trim().toLocaleLowerCase('en') === query.toLocaleLowerCase('en'))
          : null;
        if (match?.unit) setOrderUnit(String(match.unit));
      })
      .catch(error => { if (error?.name !== 'AbortError') return; });
    return () => controller.abort();
  }, [currentProduct?.categoryName, currentProduct?.name, selectedVariant, isEnquiryModalOpen]);

  if (!isEnquiryModalOpen) return null;

  // Active product: either from dropdown selection or initial prop
  // Target routing seller
  const isDirectAdmin = !currentUser || !currentUser.referenceId;
  const routingRepName = isDirectAdmin 
    ? 'Super Admin / Central Factory Sales Desk' 
    : (assignedRep?.name || currentUser?.assignedSalesRepName || 'Sales Desk');
  const routingRepMobile = isDirectAdmin
    ? (settings.whatsappNumber || '')
    : (assignedRep?.whatsappNumber || currentUser?.assignedSalesRepWhatsApp || settings.whatsappNumber || '');
  const cleanPhone = routingRepMobile.replace(/[^0-9]/g, '');

  const handleWhatsAppSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const matchQty = String(quantity).match(/\d+/);
    const cleanNumQty = matchQty ? parseInt(matchQty[0], 10) : 10;
    const modelNum = currentProduct ? currentProduct.modelNumber : 'GENERAL';
    const prodTitle = currentProduct ? currentProduct.name : 'General Enquiry';

    // Record in database via CRM router
    try {
      await fetch('/api/crm/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser?.id,
          name: name || currentUser?.fullName || 'B2B Client',
          shopName: company || currentUser?.shopName || 'Shop Partner',
          phone: phone || currentUser?.mobile || '',
          email: email || currentUser?.email || '',
          city: city || currentUser?.city || '',
          state: state || currentUser?.state || '',
          productName: prodTitle,
          modelNumber: modelNum,
          productId: currentProduct?.id,
          selectedVariant: selectedVariant || undefined,
          quantity: cleanNumQty,
          items: [{
            id: `item-${Date.now()}-1`,
            modelNumber: modelNum,
            productName: prodTitle,
            variant: selectedVariant || undefined,
            quantity: cleanNumQty,
            unit: orderUnit,
            status: 'active'
          }],
          message,
          inquiryPiRequired,
          inquiryPiInstructions: inquiryPiRequired ? inquiryPiInstructions : undefined,
          source: isDirectAdmin ? 'Direct Admin Circular Button' : 'WhatsApp Modal',
          destination: isDirectAdmin ? 'Direct Admin' : `Assigned Seller: ${routingRepName}`,
          isDirectAdmin
        })
      });
    } catch (e) {
      console.error('Failed to record CRM enquiry:', e);
    }

    // Build universal format item line
    const rawSupply = selectedVariant?.toLowerCase().includes('skd') ? 'SKD' : selectedVariant?.toLowerCase().includes('housing') ? 'Housing' : 'Finish';
    const universalLine = formatUniversalItemLine(
      {
        modelNumber: currentProduct?.modelNumber || 'ITEM',
        productName: currentProduct?.name || selectedVariant,
        configSummary: selectedVariant,
        supplyType: normalizeSupplyType(rawSupply),
        quantity: cleanNumQty,
        unit: orderUnit
      },
      {
        index: 1,
        includeIndex: true,
        includeQuantity: true
      }
    );

    const lines: string[] = [
      `🏢 *Shop:* ${company || currentUser?.shopName || 'B2B Client'}`,
      `📍 *City:* ${city || currentUser?.city || 'Surat'}`,
      universalLine
    ];

    if (message && message.trim()) {
      lines.push(`📝 *Notes:* ${message.trim()}`);
    }

    if (inquiryPiRequired) {
      lines.push(`📊 *Estimate PI Requested:* Yes`);
      if (inquiryPiInstructions && inquiryPiInstructions.trim()) {
        lines.push(`📋 *PI Instructions:* ${inquiryPiInstructions.trim()}`);
      }
    }

    const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
    
    setSubmitting(false);
    setSubmitted(true);

    // Open WhatsApp in new tab
    void shareWhatsAppUrl(whatsappUrl, 'Share inquiry');
    setTimeout(() => {
      closeEnquiryModal();
      setSubmitted(false);
    }, 1200);
  };

  const handleOnlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    const matchQty = String(quantity).match(/\d+/);
    const cleanNumQty = matchQty ? parseInt(matchQty[0], 10) : 10;
    const modelNum = currentProduct ? currentProduct.modelNumber : 'GENERAL';
    const prodTitle = currentProduct ? currentProduct.name : 'General Enquiry';

    try {
      await fetch('/api/crm/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: currentUser?.id,
          name: name || currentUser?.fullName || 'B2B Client',
          shopName: company || currentUser?.shopName || 'Shop Partner',
          phone: phone || currentUser?.mobile || '',
          email: email || currentUser?.email || '',
          city: city || currentUser?.city || '',
          productName: prodTitle,
          modelNumber: modelNum,
          productId: currentProduct?.id,
          selectedVariant: selectedVariant || undefined,
          quantity: cleanNumQty,
          items: [{
            id: `item-${Date.now()}-1`,
            modelNumber: modelNum,
            productName: prodTitle,
            variant: selectedVariant || undefined,
            quantity: cleanNumQty,
            unit: orderUnit,
            status: 'active'
          }],
          message,
          inquiryPiRequired,
          inquiryPiInstructions: inquiryPiRequired ? inquiryPiInstructions : undefined,
          source: 'Online Form'
        })
      });
    } catch (e) {
      console.error('Failed to record CRM enquiry:', e);
    }

    setSubmitting(false);
    setSubmitted(true);
    setTimeout(() => {
      closeEnquiryModal();
      setSubmitted(false);
    }, 1200);
  };

  return (
    <div id="enquiry-modal-backdrop" data-theme-modal-backdrop="true" className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-14 sm:pt-4 bg-slate-950/70 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200">
      <div 
        className="bg-white rounded-2xl shadow-2xl max-w-lg w-full my-auto sm:my-0 overflow-hidden border border-slate-200 animate-in zoom-in-95 duration-200 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        id="enquiry-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="enquiry-modal-title"
        data-theme-modal="enquiry"
      >
        {/* Modal Header */}
        <div data-theme-dialog-title="true" className="p-4 sm:p-5 flex items-center justify-between border-b shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 id="enquiry-modal-title" className="font-bold text-sm sm:text-base text-white">
                {currentProduct ? `Enquire for Model ${currentProduct.modelNumber}` : 'B2B Lighting & SKD Enquiry'}
              </h3>
              <p className="text-[11px] text-slate-400">
                Direct quotation & spec sheet request
              </p>
            </div>
          </div>

          <button
            onClick={closeEnquiryModal}
            data-theme-button="danger"
            aria-label="Close enquiry form"
            className="p-1.5 rounded-lg transition-colors"
            id="close-enquiry-modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div data-theme-dialog-body="true" className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {submitted ? (
            <div className="text-center py-8 space-y-3">
              <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <h4 className="text-lg font-bold text-slate-900">Enquiry Recorded Successfully!</h4>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Thank you for your enquiry. Our engineering & quotation desk at HOC Lighting Solution has received your specifications and will respond shortly via WhatsApp / Email.
              </p>
              <div className="pt-4">
                <button
                  onClick={() => {
                    setSubmitted(false);
                    closeEnquiryModal();
                  }}
                  className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800 transition-colors"
                >
                  Close Window
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleWhatsAppSubmit} className="space-y-4">
              {/* Dynamic Model Number Selector */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Model Number:
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setSelectedVariant('');
                  }}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-300 rounded-xl focus:border-amber-500 focus:outline-hidden font-semibold text-slate-900 cursor-pointer"
                  id="enquiry-model-select"
                >
                  <option value="">-- General Inquiry / All Products --</option>
                  {products
                    .filter(p => p.status !== 'hidden')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        Model {p.modelNumber} - {p.name} {p.wattage ? `(${p.wattage})` : ''}
                      </option>
                    ))}
                </select>
              </div>

              {/* Product Info Preview */}
              {currentProduct && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center gap-3">
                  {currentProduct.mainImage && currentProduct.mainImage.trim() ? (
                    <img
                      src={currentProduct.mainImage.trim()}
                      alt={currentProduct.name}
                      className="w-14 h-14 object-contain bg-white rounded-lg border border-slate-200 p-1 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 bg-white rounded-lg border border-slate-200 p-1 shrink-0 flex items-center justify-center text-slate-400">
                      <Box className="w-6 h-6 stroke-[1.2]" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="bg-amber-100 text-amber-900 text-[10px] font-extrabold px-1.5 py-0.5 rounded">
                        Model: {currentProduct.modelNumber}
                      </span>
                      <span className="text-[11px] text-slate-500 truncate">{currentProduct.categoryName}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                      {currentProduct.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {currentProduct.wattage} {currentProduct.brightness ? `• ${currentProduct.brightness}` : ''}
                    </div>
                  </div>
                </div>
              )}

              {/* Wattage / Variant Selector (Only shown if admin entered wattages or variants) */}
              {(() => {
                const adminWattages = (currentProduct?.availableWattages && currentProduct.availableWattages.length > 0)
                  ? currentProduct.availableWattages.filter(Boolean)
                  : (currentProduct?.wattage
                      ? currentProduct.wattage.split(/[\/,]/).map(s => s.trim()).filter(Boolean)
                      : []);
                
                const validVariants = (currentProduct?.variants || []).filter(v => 
                  Boolean(v.watt?.trim() || v.voltage?.trim() || v.cutout?.trim() || v.cct?.trim())
                );

                if (adminWattages.length === 0 && validVariants.length === 0) return null;

                if (adminWattages.length > 0) {
                  return (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        Select Preferred Wattage:
                      </label>
                      <select
                        value={selectedVariant}
                        onChange={(e) => setSelectedVariant(e.target.value)}
                        className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                      >
                        <option value="">-- Any / All Wattages in Catalogue --</option>
                        {adminWattages.map((watt, idx) => (
                          <option key={idx} value={watt}>
                            {watt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                return (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Select Preferred Model Variant:
                    </label>
                    <select
                      value={selectedVariant}
                      onChange={(e) => setSelectedVariant(e.target.value)}
                      className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                    >
                      <option value="">-- Any / All Variants in Catalogue --</option>
                      {validVariants.map((v, idx) => {
                        const label = [
                          v.watt ? `Watt: ${v.watt}` : '',
                          v.voltage ? `Volt: ${v.voltage}` : '',
                          v.cutout ? `Cutout: ${v.cutout}` : '',
                          v.cct ? `CCT: ${v.cct}` : ''
                        ].filter(Boolean).join(' | ');
                        return (
                          <option key={idx} value={label}>
                            Variant #{idx + 1}: {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                );
              })()}

              {/* Contact Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Full Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                    id="enquiry-name-input"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    WhatsApp Phone Number *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="WhatsApp Phone Number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                    id="enquiry-phone-input"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Company / Firm Name
                  </label>
                  <input
                    type="text"
                    placeholder="Company / Firm Name"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <IndiaLocationFields
                  state={state}
                  district={city}
                  onStateChange={setState}
                  onDistrictChange={setCity}
                  stateLabel="State / UT"
                  districtLabel="District"
                  stateClassName="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  districtClassName="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="Email Address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Required Quantity
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      placeholder="Required Quantity"
                      value={quantity}
                      onKeyDown={blockNonIntegerQuantityKeys}
                      onChange={(e) => setQuantity(sanitizeIntegerQuantityInput(e.target.value))}
                      className="w-full min-w-0 flex-1 text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                    />
                    <input aria-label="Enquiry unit" value={orderUnit} readOnly className="w-16 shrink-0 text-xs p-2.5 text-center font-bold bg-slate-100 border border-slate-200 rounded-xl cursor-default" />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Specific Project Requirements (Optional):
                </label>
                <textarea
                  rows={2}
                  placeholder="Specific requirements, CCT, driver preference, etc..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full text-xs p-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:border-amber-500 focus:outline-hidden"
                />
              </div>

              {/* Estimate PI Checkbox Panel */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={inquiryPiRequired}
                    onChange={(e) => setInquiryPiRequired(e.target.checked)}
                    className="w-4 h-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-amber-600" />
                      Request Estimate Proforma Invoice
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Routes directly to Accounting Hub for official PDF quotation and rate approval.
                    </span>
                  </div>
                </label>

                {inquiryPiRequired && (
                  <div className="pt-2 space-y-2">
                    <div className="bg-white rounded-lg border border-amber-300 overflow-hidden text-xs">
                      <div className="bg-amber-100/70 p-2 font-bold text-amber-950 flex items-center justify-between text-[11px]">
                        <span>Estimate PI Item Row Specification</span>
                        <span>1 Line Item</span>
                      </div>
                      <table className="w-full text-left">
                        <thead className="bg-slate-50 text-[10px] uppercase font-bold text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="p-2">Model</th>
                            <th className="p-2">Item Description</th>
                            <th className="p-2">Specifications</th>
                            <th className="p-2 text-right">Quantity</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-100">
                            <td className="p-2 font-mono font-bold text-amber-800">
                              {currentProduct?.modelNumber || 'HOC-SPEC-01'}
                            </td>
                            <td className="p-2 font-medium text-slate-800">
                              {currentProduct?.name || 'Commercial LED Fitting'}
                            </td>
                            <td className="p-2 text-slate-600 text-[11px]">
                              {selectedVariant || currentProduct?.wattage || 'Standard Specification'}
                            </td>
                            <td className="p-2 text-right font-mono font-bold text-slate-900">
                              {quantity} {orderUnit}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    <textarea
                      rows={2}
                      placeholder="Special PI instructions (e.g. custom rate breakdown, GST billing details, payment milestones)..."
                      value={inquiryPiInstructions}
                      onChange={(e) => setInquiryPiInstructions(e.target.value)}
                      className="w-full text-xs p-2 bg-white border border-amber-300 rounded-lg focus:ring-1 focus:ring-amber-500 outline-none"
                    />
                  </div>
                )}
              </div>

              {/* WhatsApp Toggle Option */}
              <WhatsAppToggleCheckbox
                checked={sendWhatsapp}
                onChange={setSendWhatsapp}
                label="Send WhatsApp Notification"
              />

              {/* Action Buttons */}
              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={(e) => sendWhatsapp ? handleWhatsAppSubmit(e) : handleOnlineSubmit(e)}
                  disabled={submitting}
                  data-theme-button={sendWhatsapp ? "whatsapp" : "primary"}
                  className={`w-full py-3 px-4 ${sendWhatsapp ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-900 hover:bg-slate-800'} text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all cursor-pointer`}
                  id="submit-whatsapp-enquiry-btn"
                >
                  {sendWhatsapp ? <MessageSquare className="w-4 h-4 fill-white" /> : <Send className="w-4 h-4 text-white" />}
                  <span>{sendWhatsapp ? 'Send Inquiry on WhatsApp' : 'Submit Inquiry directly to CRM'}</span>
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Modal Footer */}
        <div data-theme-dialog-footer="true" className="bg-slate-50 p-3 px-6 border-t border-slate-100 text-[11px] text-slate-500 flex items-center justify-between shrink-0">
          <span>HOC Lighting Solution • B2B Desk</span>
          <span>Response time: under 1 hour</span>
        </div>
      </div>
    </div>
  );
};
