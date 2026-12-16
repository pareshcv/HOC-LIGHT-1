import React from 'react';
import { useOrderSupplyTypes } from '../../utils/useOrderSupplyTypes';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage } from '../../utils/orderItemTax';
import OrderItemSuggestionInput from '../common/OrderItemSuggestionInput';
import { getDefaultOrderUnit } from '../../utils/orderItemUnits';
import { Ban, Plus, RotateCcw } from 'lucide-react';
import {
  blockNonIntegerQuantityKeys,
  normalizeShortUnit,
  ORDER_SUPPLY_TYPES,
  sanitizeIntegerQuantityInput,
  stripSupplyTypePrefix,
  tryNormalizeSupplyType
} from '../../utils/universalOrderItemUtils';

type Props = {
  items: any[];
  onItemsChange: React.Dispatch<React.SetStateAction<any[]>>;
  showPriceFields: boolean;
  onShowPriceFieldsChange: (show: boolean) => void;
  title?: string;
  showPriceToggle?: boolean;
  showSummary?: boolean;
};

const supplyTypeOf = (item: any): string => {
  const stored = [item.supplyType, item.supply_type, item.supplyPrefix, item.itemType].find(value => typeof value === "string" && value.trim());
  if (stored) return stored.trim();
  const direct =
    tryNormalizeSupplyType(item.supplyType) ||
    tryNormalizeSupplyType(item.itemType) ||
    tryNormalizeSupplyType(item.supplyPrefix);
  if (direct) return direct;
  const variant = String(item.variant || '').trim();
  const leading = variant.match(/^(Chip\s*(?:&|and|_)\s*PCB|Extra\s*Item|Extra|Housing|Finish(?:ed)?|SKD|Strip|SMPS|Driver)\s*[·•|:-]/i);
  if (leading) return tryNormalizeSupplyType(leading[1]) || '';
  return tryNormalizeSupplyType(variant) || '';
};

const lineDescriptionOf = (item: any): string => {
  const rawPrimary = item.description !== undefined && item.description !== null && String(item.description).length > 0
    ? String(item.description)
    : String(item.customName || item.productName || item.name || '');
  const primary = rawPrimary.trim();
  const variant = stripSupplyTypePrefix(item.variant);
  if (!primary) return variant;
  if (!variant || variant.toLowerCase() === primary.toLowerCase() || primary.toLowerCase().includes(variant.toLowerCase())) return rawPrimary;
  return `${rawPrimary.trimEnd()} · ${variant}`;
};

export const OrderEditItemsEditor: React.FC<Props> = ({
  items, onItemsChange, showPriceFields, onShowPriceFieldsChange, title = 'Order Line Items', showPriceToggle = true, showSummary = true
}) => {
  const orderSupplyTypes = useOrderSupplyTypes();
  const update = (index: number, patch: Record<string, unknown>) => {
    onItemsChange(previous => previous.map((item, row) => row === index ? { ...item, ...patch } : item));
  };
  const updateSupplyType = (index: number, supplyType: string) => {
    const supplyMode = supplyType === 'Housing' ? 'housing' : supplyType === 'SKD' ? 'skd' : 'finished';
    onItemsChange(previous => previous.map((item, row) => {
      if (row !== index) return item;
      const description = lineDescriptionOf(item);
      return {
        ...item,
        supplyType,
        itemType: supplyType,
        supplyMode,
        unit: getDefaultOrderUnit(supplyType, description),
        variant: description ? `${supplyType} · ${description}` : '',
        orderLine: description ? `${supplyType} ${description}` : ''
      };
    }));
  };
  const updateDescription = (index: number, description: string) => {
    onItemsChange(previous => previous.map((item, row) => {
      if (row !== index) return item;
      const supplyType = supplyTypeOf(item) || 'Finish';
      return {
        ...item,
        description,
        customName: description,
        productName: description,
        variant: description ? `${supplyType} · ${description}` : '',
        orderLine: description ? `${supplyType} ${description}` : ''
      };
    }));
  };
  const addRow = () => onItemsChange(previous => [...previous, {
    id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    supplyType: '',
    itemType: '',
    productName: '',
    description: '',
    variant: '',
    quantity: '',
    unit: 'Pcs',
    status: 'active',
    isRejected: false
  }]);
  const toggleRejected = (index: number) => onItemsChange(previous => previous.map((item, row) => {
    if (row !== index) return item;
    const rejected = Boolean(item.isRejected || item.status === 'rejected' || item.rejected);
    return { ...item, isRejected: !rejected, rejected: !rejected, status: rejected ? 'active' : 'rejected' };
  }));
  const activeItems = items.filter(item => !item.isRejected && item.status !== 'rejected' && !item.rejected);
  const totalQuantity = activeItems.reduce((sum, item) => sum + (parseInt(String(item.quantity ?? ''), 10) || 0), 0);
  const quotedSubtotal = activeItems.reduce((sum, item) => {
    const price = Number(item.quotedPrice);
    const qty = parseInt(String(item.quantity ?? ''), 10) || 0;
    return Number.isFinite(price) && price >= 0 ? sum + price * qty : sum;
  }, 0);

  return (
    <section data-theme-order-edit-items className="w-full min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="font-extrabold text-xs uppercase tracking-wide">{title} ({items.length})</h4>
        <div className="flex items-center gap-2">
          {showPriceToggle && <label data-theme-surface-level="3" className="inline-flex items-center gap-1.5 cursor-pointer px-2.5 py-1.5 rounded-lg border text-[11px] font-bold select-none">
            <input
              type="checkbox"
              checked={showPriceFields}
              onChange={event => onShowPriceFieldsChange(event.target.checked)}
              className="w-4 h-4 accent-amber-600 cursor-pointer"
            />
            <span>Add / Edit Price</span>
          </label>}
          <button type="button" onClick={addRow} data-theme-button="success" className="inline-flex items-center gap-1 px-2.5 py-1.5 border rounded-lg text-[11px] font-bold cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Add More Item
          </button>
        </div>
      </div>

      <div data-theme-surface-level="2" className="w-full min-w-0 rounded-xl border overflow-visible">
        <div className="hidden sm:flex items-center gap-1.5 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide opacity-70">
          <div className="w-8 text-center shrink-0">#</div>
          <div className="w-32 shrink-0">Supply Type</div>
          <div className="flex-1 min-w-0">Item Name / Technical Specification</div>
          <div className="w-16 text-center shrink-0">Qty</div>
          <div className="w-[4.75rem] text-center shrink-0">Unit</div>
          {showPriceFields && <div className="w-[4.75rem] text-center shrink-0">Price</div>}
          <div className="w-8 text-center shrink-0" aria-label="Action" title="Reject / Restore">Act</div>
        </div>
        <div className="w-full min-w-0 divide-y divide-slate-200">
          {items.map((item, index) => {
            const supplyType = supplyTypeOf(item);
            const description = lineDescriptionOf(item);
            const taxPercentage = parseItemTaxPercentage(item.taxPercentage ?? item.gstRate ?? item.taxPercent) ?? getDefaultItemTaxPercentage(description);
            const unit = normalizeShortUnit(item.unit);
            const rejected = Boolean(item.isRejected || item.status === 'rejected' || item.rejected);
            const quantityValue = item.quantity === undefined || item.quantity === null ? '' : String(item.quantity);
            return (
              <div
                key={item.id || index}
                data-rejected={rejected ? "true" : "false"}
                data-theme-surface-level="3"
                className={`order-edit-line-row gap-y-0.5 p-1 sm:p-1.5 border rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-x-1.5 sm:gap-y-1.5 transition-all shadow-2xs ${rejected ? 'order-edit-line-row-rejected' : ''}`}
              >
                <div className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-1.5 sm:contents">
                  <div className="flex justify-center sm:w-8 sm:shrink-0">
                    <span className="order-edit-row-number w-6 h-6 rounded-lg font-mono font-bold text-xs inline-flex items-center justify-center">{index + 1}</span>
                  </div>
                  <div className="w-full min-w-0 sm:w-32 sm:shrink-0">
                    <select
                      aria-label={`Item ${index + 1} supply type`}
                      value={supplyType}
                      onChange={event => updateSupplyType(index, event.target.value)}
                      disabled={rejected}
                      className={`order-line-control w-full pl-2.5 pr-6 py-1.5 rounded-xl text-xs uppercase tracking-wide border cursor-pointer transition-colors ${
                        supplyType
                          ? 'font-black focus:ring-1 focus:ring-amber-500'
                          : 'font-semibold focus:ring-1 focus:ring-amber-500'
                      }`}
                    >
                      <option value="">Select</option>
                      {orderSupplyTypes.map(option => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                      {supplyType && !orderSupplyTypes.includes(supplyType) && <option value={supplyType}>{supplyType} (existing line)</option>}
                    </select>
                  </div>
                </div>
                <div className="flex w-full min-w-0 items-center gap-2 sm:contents">
                  <OrderItemSuggestionInput
                    supplyType={supplyType}
                    value={description}
                    onChange={value => updateDescription(index, value)}
                    taxPercentage={taxPercentage}
                    onTaxPercentageChange={value => update(index, { taxPercentage: value })}
                    onUnitChange={value => update(index, { unit: value })}
                    placeholder="Item Name / Technical Specification"
                    className="relative w-full min-w-0 flex-1 sm:flex-1"
                    inputClassName={rejected ? "line-through decoration-rose-600 text-rose-800" : "text-slate-900"}
                    disabled={rejected}
                    ariaLabel={`Item ${index + 1} order line`}
                  />
                  <div className={"inline-flex min-h-7 w-[4.5rem] sm:min-h-8 shrink-0 items-center justify-center gap-1 rounded-xl border px-2 text-xs " + (rejected ? "opacity-50" : "")} aria-label={"Item " + (index + 1) + " tax percentage"}>
                    <span className="opacity-70">Tax</span><strong>{taxPercentage}%</strong>
                  </div>
                </div>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:flex-nowrap sm:shrink-0">
                  <div className="w-[4.25rem] sm:w-16 shrink-0">
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="off"
                      aria-label={`Item ${index + 1} quantity`}
                      value={quantityValue}
                      onKeyDown={blockNonIntegerQuantityKeys}
                      onChange={event => {
                        const digits = sanitizeIntegerQuantityInput(event.target.value);
                        update(index, { quantity: digits === '' ? '' : parseInt(digits, 10) });
                      }}
                      placeholder="Qty"
                      disabled={rejected}
                      className="order-line-control w-full px-1.5 text-center rounded-xl border text-xs font-bold"
                    />
                  </div>
                  <div className="w-[4.75rem] shrink-0">
                    <input
                      data-unit-select="true"
                      aria-label={`Item ${index + 1} unit`}
                      value={unit}
                      readOnly
                      disabled={rejected}
                      className="order-line-control w-full rounded-xl border text-xs font-bold text-center cursor-default"
                    />
                  </div>
                  {showPriceFields && (
                    <div className="w-[4.75rem] shrink-0">
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="any"
                        aria-label={`Item ${index + 1} quoted price`}
                        value={item.quotedPrice !== undefined && item.quotedPrice !== null ? item.quotedPrice : ''}
                        onChange={event => {
                          const value = event.target.value;
                          const price = value === '' ? undefined : Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : undefined;
                          update(index, { quotedPrice: price });
                        }}
                        placeholder="₹ Price"
                        disabled={rejected}
                        className="order-line-control w-full px-1.5 text-center rounded-xl border text-xs font-bold"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    aria-pressed={rejected}
                    aria-label={`${rejected ? "Restore" : "Reject"} order line ${index + 1}`}
                    title={rejected ? "Restore order line" : "Reject order line"}
                    onClick={() => toggleRejected(index)}
                    className="order-edit-reject-button ml-auto sm:ml-0 inline-flex h-7 w-8 shrink-0 sm:h-8 items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50 hover:text-rose-800 transition-colors cursor-pointer"
                  >
                    {rejected ? <RotateCcw className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="p-4 text-center text-xs text-slate-500">No order lines yet. Add a row to continue.</p>}
        </div>
      </div>
      {showSummary && <div data-theme-surface-level="3" className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-xl border p-2.5 text-xs">
        <div><span className="block opacity-70">Active lines</span><strong>{activeItems.length}</strong></div>
        <div><span className="block opacity-70">Total quantity</span><strong>{totalQuantity} units</strong></div>
        {showPriceFields && <div><span className="block opacity-70">Quoted subtotal · reference only</span><strong>₹{quotedSubtotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></div>}
      </div>}
    </section>
  );
};
