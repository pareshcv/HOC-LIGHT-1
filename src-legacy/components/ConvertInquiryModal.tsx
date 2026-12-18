import React, { useState, useRef } from 'react';
import { fetchOrderWrite } from '../utils/orderWriteIdempotency';
import { useOrderSupplyTypes } from '../utils/useOrderSupplyTypes';
import OrderItemSuggestionInput from './common/OrderItemSuggestionInput';
import { GenerateHerePIFlow, type GenerateHerePiTarget } from './dashboard/GenerateHerePIFlow';
import { EnquiryRecord, OrderItem } from '../types';
import {
  getCleanOrderInstructions,
  SupplyType,
  ORDER_SUPPLY_TYPES,
  normalizeSupplyType,
  tryNormalizeSupplyType,
  normalizeShortUnit,
  sanitizeIntegerQuantityInput,
  blockNonIntegerQuantityKeys
} from '../utils/universalOrderItemUtils';
import { 
  X, 
  CheckCircle2, 
  FileText, 
  Factory, 
  AlertCircle, 
  Plus, 
  Trash2, 
  Edit3, 
  Package, 
  Sliders, 
  Truck,
  RotateCcw
} from 'lucide-react';

interface ConvertInquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  enquiry: EnquiryRecord | null;
  onConverted: (order: any) => void;
  userRole?: 'sales_rep' | 'admin' | 'super_admin';
  userName?: string;
}

interface EditableInquiryItem extends Omit<OrderItem, 'quantity'> {
  quantity: number | string;
  supplyType?: SupplyType;
  itemType?: string;
  unit?: string;
  isRejected?: boolean;
  rejectionReason?: string;
  isCustom?: boolean;
  customName?: string;
  description?: string;
  wattage?: string;
  shape?: string;
  bodyColor?: string;
  reflectorColor?: string;
  cct?: string;
  driverType?: string;
}

export const ConvertInquiryModal: React.FC<ConvertInquiryModalProps> = ({
  isOpen,
  onClose,
  enquiry,
  onConverted,
  userRole = 'sales_rep',
  userName = 'Sales Representative'
}) => {
  const orderSupplyTypes = useOrderSupplyTypes();

  // Parse or initialize items with complete supplyType preservation
  const initialItems: EditableInquiryItem[] = React.useMemo(() => {
    if (!enquiry) return [];
    let sourceItems: any[] = [];
    if (enquiry.inquiryItems && enquiry.inquiryItems.length > 0) {
      sourceItems = enquiry.inquiryItems;
    }

    if (sourceItems && sourceItems.length > 0) {
      return sourceItems.map((it: any) => {
        let resolvedSupply: SupplyType = 'Finish';
        const rawSupply =
          tryNormalizeSupplyType(it.supplyType) ||
          tryNormalizeSupplyType(it.supply_type) ||
          tryNormalizeSupplyType(it.supplyPrefix) ||
          (it.supplyMode === 'skd' ? 'SKD' : it.supplyMode === 'housing' ? 'Housing' : (it.supplyMode === 'finished' || it.supplyMode === 'finish' ? 'Finish' : undefined)) ||
          tryNormalizeSupplyType(it.itemType);

        if (rawSupply) {
          resolvedSupply = rawSupply;
        } else if (tryNormalizeSupplyType(it.modelNumber)) {
          resolvedSupply = tryNormalizeSupplyType(it.modelNumber)!;
        } else {
          const textToCheck = [it.variant, it.description, it.productName, it.name, it.modelNumber, enquiry.selectedVariant, enquiry.message].filter(Boolean).join(' ');
          if (/\b(?:Housing)\b/i.test(textToCheck)) {
            resolvedSupply = 'Housing';
          } else if (/\b(?:SKD)\b/i.test(textToCheck)) {
            resolvedSupply = 'SKD';
          } else {
            resolvedSupply = 'Finish';
          }
        }

        return { 
          ...it,
          supplyType: resolvedSupply,
          itemType: resolvedSupply,
          unit: normalizeShortUnit(it.unit),
          quotedPrice: it.quotedPrice || (enquiry as any).quotedPrice,
          isRejected: Boolean(it.status === 'rejected' || it.rejected || it.isRejected || false)
        };
      });
    }

    const defaultQty = typeof enquiry.quantity === 'number' 
      ? enquiry.quantity 
      : (parseInt(String(enquiry.quantity), 10) || 50);

    const textToCheck = [enquiry.productName, enquiry.productModel, enquiry.modelNumber, enquiry.selectedVariant, enquiry.message].filter(Boolean).join(' ');
    const detectedSupply: SupplyType = /\b(?:Housing)\b/i.test(textToCheck)
      ? 'Housing'
      : (/\b(?:SKD)\b/i.test(textToCheck) ? 'SKD' : 'Finish');

    return [{
      productName: enquiry.productName || enquiry.productModel || 'Standard Commercial LED Fitting',
      modelNumber: enquiry.modelNumber || 'HOC-SPEC-01',
      variant: enquiry.selectedVariant || 'Standard',
      supplyType: detectedSupply,
      itemType: detectedSupply,
      unit: 'Pcs',
      quantity: defaultQty,
      quotedPrice: (enquiry as any).quotedPrice,
      isRejected: false
    }];
  }, [enquiry]);

  const [items, setItems] = useState<EditableInquiryItem[]>(initialItems);
  const [makePi, setMakePi] = useState<boolean>(false);
  const [generatePiHere, setGeneratePiHere] = useState(false);
  const [piFlowTarget, setPiFlowTarget] = useState<GenerateHerePiTarget | null>(null);
  const [pendingConvertedOrder, setPendingConvertedOrder] = useState<any | null>(null);
  const [piInstructions, setPiInstructions] = useState<string>(enquiry?.inquiryPiInstructions || '');
  const [factoryInstructions, setFactoryInstructions] = useState<string>(enquiry ? getCleanOrderInstructions(enquiry) || '' : '');
  const [readyStockQty, setReadyStockQty] = useState<number>(0);
  const [deliveryTimeline, setDeliveryTimeline] = useState<number>(4);
  const [emergencyProduction, setEmergencyProduction] = useState<boolean>(false);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen || !enquiry) return;
    setItems(initialItems);
    setMakePi(false);
    setGeneratePiHere(false);
    setPiFlowTarget(null);
    setPendingConvertedOrder(null);
    setPiInstructions(enquiry.inquiryPiInstructions || '');
    setFactoryInstructions(getCleanOrderInstructions(enquiry) || '');
    setReadyStockQty(0);
    setDeliveryTimeline(4);
    setEmergencyProduction(false);
    setSubmitting(false);
    setError(null);
  }, [isOpen, enquiry?.id]);

  if (!isOpen || !enquiry) return null;

  // Active items calculation (excluding rejected items from manufacturing count)
  const activeItems = items.filter(it => !it.isRejected);
  const totalOrderedQty = activeItems.reduce((sum, it) => sum + (Number(it.quantity) || 0), 0);
  const toManufactureQty = Math.max(0, totalOrderedQty - (Number(readyStockQty) || 0));

  const handleUpdateItem = (index: number, field: keyof EditableInquiryItem, value: any) => {
    setItems(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  const handleToggleReject = (index: number) => {
    setItems(prev => {
      const copy = [...prev];
      const current = copy[index];
      const willReject = !current.isRejected;
      copy[index] = {
        ...current,
        isRejected: willReject,
        rejectionReason: willReject ? 'Client requested removal / spec out of scope' : undefined
      };
      return copy;
    });
  };

  const handleAddItem = () => {
    setItems(prev => [
      ...prev,
      {
        productName: '',
        modelNumber: 'HOC-SPEC-NEW',
        variant: '',
        supplyType: 'Finish',
        itemType: 'Finish',
        quantity: '',
        unit: 'Pcs',
        isRejected: false
      }
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || !enquiry) return;
    if (activeItems.length === 0) {
      setError('At least one active item is required to convert to order.');
      return;
    }
    if (activeItems.some(item => item.taxPercentage == null || ![0, 5, 12, 18, 28].includes(Number(item.taxPercentage)))) {
      setError('Select a tax percentage for every active inquiry item before conversion.');
      return;
    }
    const missingQtyIndex = items.findIndex(it => !it.isRejected && (!(parseInt(String(it.quantity ?? ''), 10) >= 1)));
    if (missingQtyIndex !== -1) {
      setError(`Please enter a valid whole-number quantity (at least 1) for Item #${missingQtyIndex + 1}.`);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setError(null);

    try {
      const payload = {
        items: items.map(it => {
          const supply = tryNormalizeSupplyType(it.supplyType) || tryNormalizeSupplyType(it.itemType) || tryNormalizeSupplyType(it.modelNumber) || 'Finish';
          const parsedQty = parseInt(String(it.quantity ?? ''), 10);
          return {
            ...it,
            productName: it.productName,
            modelNumber: it.modelNumber,
            variant: it.variant,
            supplyType: supply,
            itemType: supply,
            unit: normalizeShortUnit(it.unit),
            quantity: Number.isFinite(parsedQty) && parsedQty >= 1 ? parsedQty : 1,
            isRejected: !!it.isRejected,
            status: it.isRejected ? 'rejected' : 'active',
            rejectionReason: it.rejectionReason
          };
        }),
        makePi: makePi || generatePiHere,
        generatePiHere,
        piInstructions: makePi || generatePiHere ? piInstructions : undefined,
        factoryInstructions,
        shareInstructions: factoryInstructions,
        readyStockQty: Number(readyStockQty) || 0,
        toManufactureQty,
        totalOrderedQty,
        deliveryTimeline: Number(deliveryTimeline),
        emergencyProduction,
        convertedBy: userName,
        convertedRole: userRole === 'admin' || userRole === 'super_admin' ? 'admin' : 'sales_rep'
      };

      const res = await fetchOrderWrite(`/api/crm/enquiries/${encodeURIComponent(enquiry.id)}/convert-to-order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.order?.id) {
        throw new Error(data.message || data.error || `Conversion failed (HTTP ${res.status}). Please retry or refresh the inquiry.`);
      }

      if (generatePiHere && data.order?.id) {
        setPendingConvertedOrder(data.order);
        setPiFlowTarget({
          kind: 'order',
          id: String(data.order.id),
          referenceId: String(data.order.masterOrderId || data.order.id),
          party: data.order.customerShopName || data.order.customerName || enquiry.customerShopName || enquiry.customerName || '',
          mobile: data.order.customerMobile || enquiry.customerMobile || enquiry.customerPhone,
          customerCity: data.order.customerCity || data.order.city || enquiry.city || '',
          items: data.order.items || payload.items
        });
        return;
      }
      onConverted(data.order);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Error converting inquiry');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <>
    <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/60 backdrop-blur-sm p-1 sm:p-4 pt-14 sm:pt-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-[calc(100vw-8px)] sm:max-w-4xl w-full shadow-2xl border border-gray-200 overflow-hidden my-auto sm:my-6 max-h-[calc(100dvh-4.5rem)] sm:max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-xl">
              <CheckCircle2 className="w-6 h-6 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold">Convert Inquiry to Factory Order</h2>
              <p className="text-xs text-emerald-100">
                Inquiry #{enquiry.id} • {enquiry.customerShopName || enquiry.customerName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/20 rounded-lg transition-colors text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto flex-1 space-y-6">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Client & Inquiry Info Card */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-gray-50 rounded-xl border border-gray-200 text-sm">
            <div>
              <span className="text-xs text-gray-500 block">Client / Shop</span>
              <span className="font-semibold text-gray-800">{enquiry.customerShopName || enquiry.customerName}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">Mobile Phone</span>
              <span className="font-semibold text-gray-800">{enquiry.customerMobile || enquiry.customerPhone || 'N/A'}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">City / Location</span>
              <span className="font-semibold text-gray-800">{enquiry.city || 'N/A'}</span>
            </div>
            <div>
              <span className="text-xs text-gray-500 block">Sales Representative</span>
              <span className="font-semibold text-gray-800">{enquiry.salesRepName || userName}</span>
            </div>
          </div>

          {/* Item Specification Review & Modifications */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-bold text-gray-900 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-emerald-600" />
                  Order Items & Technical Specifications
                </h3>
                <p className="text-xs text-gray-500">
                  Review and customize product model, wattage, CCT, driver, and quantity before placing to factory.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddItem}
                className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold flex items-center gap-1.5 border border-emerald-200 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Item
              </button>
            </div>

            <div className="space-y-2">
              {items.map((item, idx) => (
                <div 
                  key={idx} 
                  className={`p-1 sm:p-3 rounded-xl border transition-all ${
                    item.isRejected 
                      ? 'bg-gray-100 border-gray-300 opacity-60' 
                      : 'bg-white border-gray-200 shadow-sm hover:border-emerald-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1 mb-0.5 sm:mb-2 sm:pb-1.5 sm:border-b border-gray-100">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-gray-200 text-gray-700 text-xs font-bold rounded">
                        Item #{idx + 1}
                      </span>
                      {/* Supply Type Selector across all 7 divisions */}
                      <select
                        aria-label={`Item ${idx + 1} supply type`}
                        disabled={item.isRejected}
                        value={normalizeSupplyType(item.supplyType || item.itemType || 'Finish')}
                        onChange={(e) => {
                          const selectedType = normalizeSupplyType(e.target.value);
                          handleUpdateItem(idx, 'supplyType', selectedType);
                          handleUpdateItem(idx, 'itemType', selectedType);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-black uppercase tracking-wide text-slate-900 focus:ring-1 focus:ring-emerald-500 cursor-pointer disabled:opacity-60"
                      >
                        {orderSupplyTypes.map(sType => (
                          <option key={sType} value={sType}>{sType}</option>
                        ))}
                        {item.supplyType === 'SKD' && <option value="SKD" disabled>SKD (existing line)</option>}
                      </select>
                      {item.quotedPrice && (
                        <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-mono font-bold rounded">
                          Quoted Ref: ₹{item.quotedPrice}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleToggleReject(idx)}
                        className={`text-xs px-2.5 py-1 rounded-md font-medium transition-colors ${
                          item.isRejected 
                            ? 'bg-amber-100 text-amber-800 hover:bg-amber-200' 
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {item.isRejected ? <RotateCcw className="w-3 h-3 inline mr-1" /> : null}
                        {item.isRejected ? 'Restore Item' : 'Mark Rejected'}
                      </button>
                      {items.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(idx)}
                          className="p-1 text-gray-400 hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-x-1.5 gap-y-0.5 md:gap-3">
                    <div className="md:col-span-2 space-y-1">
                      <label className="text-xs text-gray-600 font-medium">Product Name / Model</label>
                      <OrderItemSuggestionInput
                        supplyType={item.supplyType || item.itemType || 'Finish'}
                        value={item.productName || ''}
                        disabled={item.isRejected}
                        onChange={(value) => handleUpdateItem(idx, 'productName', value)}
                        taxPercentage={item.taxPercentage}
                        onTaxPercentageChange={value => handleUpdateItem(idx, 'taxPercentage', value)}
                        onUnitChange={value => handleUpdateItem(idx, 'unit', value)}
                        placeholder="Product name / model"
                        className="relative w-full"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-600 font-medium">Tax %</label>
                      <div aria-label={"Tax percentage for inquiry line " + (idx + 1)} className={"flex min-h-7 md:min-h-9 items-center rounded-xl border px-2 md:px-3 text-xs " + (item.isRejected ? "opacity-50" : "")}>
                        <strong>{item.taxPercentage != null ? item.taxPercentage + "%" : "—"}</strong><span className="ml-1 text-gray-500">from suggestion</span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-600 font-medium">Quantity</label>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete="off"
                        placeholder="Qty"
                        value={item.quantity === undefined || item.quantity === null ? '' : String(item.quantity)}
                        disabled={item.isRejected}
                        onKeyDown={blockNonIntegerQuantityKeys}
                        onChange={(e) => {
                          const digits = sanitizeIntegerQuantityInput(e.target.value);
                          handleUpdateItem(idx, 'quantity', digits === '' ? '' : parseInt(digits, 10));
                        }}
                        className={`w-full px-3 py-1.5 border rounded-lg text-sm font-semibold ${
                          item.isRejected ? 'line-through bg-gray-200' : 'bg-white border-gray-300 focus:ring-1 focus:ring-emerald-500'
                        }`}
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-gray-600 font-medium">Unit</label>
                      <input
                        data-unit-select="true"
                        aria-label={`Unit for inquiry line ${idx + 1}`}
                        value={normalizeShortUnit(item.unit)}
                        disabled={item.isRejected}
                        readOnly
                        className={`w-full px-2.5 py-1.5 border rounded-lg text-sm font-semibold text-center cursor-default ${
                          item.isRejected ? 'bg-gray-200' : 'bg-white border-gray-300 focus:ring-1 focus:ring-emerald-500'
                        }`}
                      />
                    </div>
                    <div className="col-span-2 md:col-span-3 space-y-1">
                      <label className="text-xs text-gray-600 font-medium">Specification Details (CCT, Driver, Cutout, Housing Color)</label>
                      <OrderItemSuggestionInput supplyType={item.supplyType || item.itemType || 'Finish'} value={item.variant || ''} disabled={item.isRejected} placeholder="e.g. 4000K Neutral White | Philips HPF Driver | White Body" onChange={(value) => handleUpdateItem(idx, 'variant', value)} className="relative w-full" />
                    </div>
                  </div>

                  {item.isRejected && (
                    <div className="mt-2 text-xs text-red-600 bg-red-50 p-2 rounded border border-red-100 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Item Rejected: {item.rejectionReason} (Will not be produced)</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Commercial Proforma Invoice (PI) Decision Panel */}
          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={makePi}
                    onChange={(e) => setMakePi(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-emerald-600 rounded border-gray-300 focus:ring-emerald-500"
                  />
                  <div>
                    <span className="font-bold text-gray-900 text-sm flex items-center gap-2">
                      <FileText className="w-4 h-4 text-amber-600" />
                      Make Commercial Proforma Invoice (PI)
                    </span>
                    <span className="text-xs text-gray-600 block">
                      {makePi ? 'Route PI to Accounting for review.' : 'Unchecked: Order routes directly to the Factory production queue.'}
                    </span>
                  </div>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-emerald-800">
                  <input
                    type="checkbox"
                    checked={generatePiHere}
                    onChange={(event) => {
                      setGeneratePiHere(event.target.checked);
                      if (event.target.checked) setMakePi(true);
                    }}
                    className="h-4 w-4 rounded border-gray-300 text-emerald-600"
                  />
                  Generate here
                </label>
              </div>
            </div>

            {makePi && (
              <div className="mt-3 space-y-1.5 pt-2 border-t border-amber-200">
                <label className="text-xs font-semibold text-amber-900 block">
                  PI Instructions (Special rates, GST, and payment terms):
                </label>
                <textarea
                  rows={2}
                  value={piInstructions}
                  onChange={(e) => setPiInstructions(e.target.value)}
                  placeholder="Specify custom rates per model, payment advance %, credit terms, or GST billing notes..."
                  className="w-full p-2.5 text-sm bg-white border border-amber-300 rounded-lg focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
            )}
          </div>

          {/* Factory Production & Dispatch Instructions */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-gray-800 flex items-center gap-1.5">
              <Factory className="w-4 h-4 text-emerald-600" />
              Factory Instructions (Production, transport and packing notes):
            </label>
            <textarea
              rows={3}
              value={factoryInstructions}
              onChange={(e) => setFactoryInstructions(e.target.value)}
              placeholder="e.g. Urgent dispatch needed by 5th. Transport via Madhur Courier. Bubble wrap + corner guards required. Standard HOC warranty labels."
              className="w-full p-3 text-sm bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>

          {/* Urgent Processing & Delivery Timeline Scheduling */}
          <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-4 space-y-3.5">
            <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-amber-600" />
              URGENT PROCESSING & DELIVERY TIMELINE
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Delivery Timeline Dropdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Delivery Timeline (Days) *
                </label>
                <select
                  value={deliveryTimeline}
                  onChange={(e) => setDeliveryTimeline(Number(e.target.value))}
                  className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none font-semibold text-slate-800"
                >
                  <option value={0}>0 Days (Deliver TODAY - Very, Very Urgent) 🚨</option>
                  <option value={1}>1 Day (Deliver TOMORROW - Very Urgent) ⚡</option>
                  <option value={2}>2 Days (Deliver Day After Tomorrow)</option>
                  <option value={3}>3 Days (Deliver in 3 Days)</option>
                  <option value={4}>4 Days (4 Days - Standard Factory SLA) [Default]</option>
                  <option value={5}>5 Days (Deliver in 5 Days)</option>
                  <option value={7}>7 Days (Deliver in 7 Days)</option>
                  <option value={10}>10 Days (Deliver in 10 Days)</option>
                </select>
                <p className="text-[10px] text-amber-800 italic">
                  0 Days = Deliver Today. 1 Day = Deliver Tomorrow. Compulsory default is 4 Days.
                </p>
              </div>

              {/* Emergency Production Checkbox */}
              <div className="flex items-start gap-2.5 pt-1.5 sm:pt-6">
                <input
                  type="checkbox"
                  id="emergency_prod"
                  checked={emergencyProduction}
                  onChange={(e) => setEmergencyProduction(e.target.checked)}
                  className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-gray-300 cursor-pointer mt-0.5"
                />
                <label htmlFor="emergency_prod" className="text-xs font-bold text-slate-800 cursor-pointer select-none">
                  <span className="text-rose-600 block">🚨 EMERGENCY PRODUCTION PRIORITY</span>
                  <span className="text-[10px] text-gray-500 font-medium block mt-0.5">
                    Check this option to bypass the standard queue and stamp this order with an OVERLAPPING URGENT stamp immediately.
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Ready Stock vs Fresh Manufacturing Split Summary */}
          <div className="p-4 bg-teal-50 border border-teal-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs text-teal-900 font-bold uppercase tracking-wider">
              <span className="flex items-center gap-1">
                <Package className="w-4 h-4 text-teal-700" />
                Factory Stock & Production Allocation Preview
              </span>
              <span>Total: {totalOrderedQty} Units</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="bg-white p-2.5 rounded-lg border border-teal-100">
                <span className="text-xs text-gray-500 block">Total Order</span>
                <span className="text-lg font-bold text-gray-900">{totalOrderedQty} Pcs</span>
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-teal-100">
                <label className="text-xs text-gray-500 block">Ready Stock in Store (Pcs)</label>
                <input
                  type="number"
                  min="0"
                  max={totalOrderedQty}
                  value={readyStockQty}
                  onChange={(e) => setReadyStockQty(Math.min(totalOrderedQty, Math.max(0, parseInt(e.target.value, 10) || 0)))}
                  className="w-full font-bold text-emerald-700 text-base border-b border-dashed border-teal-400 focus:outline-none"
                />
              </div>
              <div className="bg-white p-2.5 rounded-lg border border-teal-100">
                <span className="text-xs text-gray-500 block">Fresh Production Needed</span>
                <span className="text-lg font-bold text-amber-700">{toManufactureQty} Pcs</span>
              </div>
            </div>
            <p className="text-[11px] text-teal-800">
              ℹ️ Factory Raw Material requisition and Assembly JV will only issue components for {toManufactureQty} pcs. Dispatch will verify full {totalOrderedQty} pcs.
            </p>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200">
          {error && <div role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-800">{error}</div>}
          <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-gray-500">
            Order ID format: <span className="font-mono font-semibold text-gray-700">OD{'{Time}{Date}_{Seq}'}</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleSubmit}
              className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold text-sm rounded-xl shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Converting...' : 'Confirm & Place Factory Order'}
            </button>
          </div>
          </div>
        </div>
      </div>
    </div>
    {piFlowTarget && (
      <GenerateHerePIFlow
        target={piFlowTarget}
        actorName={userName}
        onComplete={() => {
          if (pendingConvertedOrder) {
            onConverted(pendingConvertedOrder);
            onClose();
          }
        }}
        onDismiss={() => {
          if (pendingConvertedOrder) onConverted(pendingConvertedOrder);
          setPiFlowTarget(null);
          onClose();
        }}
      />
    )}
    </>
  );
};
