import React from 'react';
import OrderItemSuggestionInput from '../common/OrderItemSuggestionInput';
import { Ban, Plus, RotateCcw } from 'lucide-react';

type Props = {
  items: any[];
  onItemsChange: React.Dispatch<React.SetStateAction<any[]>>;
  showPriceFields: boolean;
  onShowPriceFieldsChange: (show: boolean) => void;
  title?: string;
  showPriceToggle?: boolean;
  showSummary?: boolean;
};

const DEFAULT_UNITS = ['Pcs', 'PCS', 'Mtrs', 'Kgs', 'Ft', 'Gms', 'Sets', 'Kits', 'Boxes', 'Rolls'];

const supplyTypeOf = (item: any): string => {
  const value = String(item.supplyType || item.itemType || item.supplyPrefix || item.variant || '').toLowerCase();
  if (value.includes('housing')) return 'Housing';
  if (value.includes('skd')) return 'SKD';
  if (value.includes('finish')) return 'Finish';
  return '';
};

const lineDescriptionOf = (item: any): string => {
  const stripSupplyPrefix = (value: unknown) =>
    String(value || '').trim().replace(/^(?:finish(?:ed)?|complete|skd|housing)\s*[·•|:-]?\s*/i, '').trim();
  const rawPrimary = item.description !== undefined && item.description !== null && String(item.description).length > 0
    ? String(item.description)
    : String(item.customName || item.productName || item.name || '');
  const primary = rawPrimary.trim();
  const variant = stripSupplyPrefix(item.variant);
  if (!primary) return variant;
  if (!variant || variant.toLowerCase() === primary.toLowerCase() || primary.toLowerCase().includes(variant.toLowerCase())) return rawPrimary;
  return `${rawPrimary.trimEnd()} · ${variant}`;
};

export const OrderEditItemsEditor: React.FC<Props> = ({
  items, onItemsChange, showPriceFields, onShowPriceFieldsChange, title = 'Order Line Items', showPriceToggle = true, showSummary = true
}) => {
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
    quantity: 1,
    unit: 'Pcs',
    modelNumber: 'Custom',
    status: 'active',
    isRejected: false
  }]);
  const toggleRejected = (index: number) => onItemsChange(previous => previous.map((item, row) => {
    if (row !== index) return item;
    const rejected = Boolean(item.isRejected || item.status === 'rejected' || item.rejected);
    return { ...item, isRejected: !rejected, rejected: !rejected, status: rejected ? 'active' : 'rejected' };
  }));
  const activeItems = items.filter(item => !item.isRejected && item.status !== 'rejected' && !item.rejected);
  const totalQuantity = activeItems.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);
  const quotedSubtotal = activeItems.reduce((sum, item) => {
    const price = Number(item.quotedPrice);
    return Number.isFinite(price) && price >= 0 ? sum + price * (Number(item.quantity) || 0) : sum;
  }, 0);

  return (
    <section data-theme-order-edit-items className="w-full min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="font-extrabold text-xs text-slate-800 uppercase tracking-wide">{title} ({items.length})</h4>
        <div className="flex items-center gap-2">
          {showPriceToggle && <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-800 select-none">
            <input
              type="checkbox"
              checked={showPriceFields}
              onChange={event => onShowPriceFieldsChange(event.target.checked)}
              className="w-4 h-4 accent-amber-600 cursor-pointer"
            />
            <span>Add / Edit Price</span>
          </label>}
          <button type="button" onClick={addRow} className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-lg text-[11px] font-bold">
            <Plus className="w-3.5 h-3.5" /> Add More Item
          </button>
        </div>
      </div>

      <div data-theme-surface-level="2" className="w-full min-w-0 rounded-xl border overflow-hidden">
        <div className="hidden sm:flex items-center gap-2 px-2 py-1.5 text-[10px] font-bold uppercase tracking-wide opacity-70">
          <div className="w-6 text-center">#</div><div className="w-24">Supply Type</div>
          <div className="flex-1 min-w-0">Item Name / Technical Specification</div><div className="w-20">Model</div>
          <div className="w-16 text-center">Qty</div><div className="w-14 text-center">Unit</div>
          {showPriceFields && <div className="w-[4.5rem] text-center">Price</div>}<div className="w-16 text-center">Action</div>
        </div>
        <div className="w-full min-w-0 divide-y divide-slate-200">
          {items.map((item, index) => {
            const supplyType = supplyTypeOf(item);
            const description = lineDescriptionOf(item);
            const unit = String(item.unit || 'Pcs');
            const units = DEFAULT_UNITS.includes(unit) ? DEFAULT_UNITS : [...DEFAULT_UNITS, unit];
            const rejected = Boolean(item.isRejected || item.status === 'rejected' || item.rejected);
            return (
              <div
                key={item.id || index}
                data-rejected={rejected ? "true" : "false"}
                data-theme-surface-level="3"
                className={`order-edit-line-row p-1.5 bg-slate-50 hover:bg-amber-50/30 border border-slate-200 hover:border-amber-300 rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 transition-all shadow-2xs ${rejected ? 'bg-rose-950/35' : ''}`}
              >
                <div className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-1.5 sm:contents">
                  <div className="flex justify-center sm:w-8 sm:shrink-0">
                    <span className="order-edit-row-number w-6 h-6 rounded-lg bg-slate-900 text-amber-400 font-mono font-bold text-xs inline-flex items-center justify-center">{index + 1}</span>
                  </div>
                  <div className="w-full min-w-0 sm:w-24 sm:shrink-0">
                    <select
                      aria-label={`Item ${index + 1} supply type`}
                      value={supplyType}
                      onChange={event => updateSupplyType(index, event.target.value)}
                      disabled={rejected}
                      className={`order-line-control w-full rounded-lg text-xs uppercase tracking-wider border cursor-pointer transition-colors ${
                        supplyType === 'Housing'
                          ? 'bg-amber-50 text-amber-950 border-amber-300 font-black focus:ring-1 focus:ring-amber-500'
                          : supplyType === 'Finish'
                          ? 'bg-emerald-50 text-emerald-950 border-emerald-300 font-black focus:ring-1 focus:ring-amber-500'
                          : 'bg-white text-slate-600 border-slate-300 font-semibold focus:ring-1 focus:ring-amber-500'
                      }`}
                    >
                      <option value="">Select</option>
                      <option value="Finish">Finish</option>
                      <option value="Housing">Housing</option>
                      {supplyType === 'SKD' && <option value="SKD" disabled>SKD (existing line)</option>}
                    </select>
                  </div>
                  <button type="button" aria-pressed={rejected} aria-label={`${rejected ? "Restore" : "Reject"} order line ${index + 1}`} title={rejected ? "Restore order line" : "Reject order line"} onClick={() => toggleRejected(index)} className="order-edit-reject-button inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-2 text-rose-700 hover:bg-rose-50 hover:text-rose-800 transition-colors">
                    {rejected ? <RotateCcw className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                    <span className="text-[10px] font-bold">{rejected ? 'Restore' : 'Reject'}</span>
                  </button>
                </div>
                <div className="w-full min-w-0 sm:contents">
                  <OrderItemSuggestionInput
                    supplyType={supplyType || 'Finish'}
                    value={description}
                    onChange={value => updateDescription(index, value)}
                    placeholder="Item Name / Technical Specification"
                    className="relative w-full min-w-0 sm:flex-1"
                    inputClassName={rejected ? "line-through decoration-rose-600 text-rose-800" : "text-slate-900"}
                    disabled={rejected}
                    ariaLabel={`Item ${index + 1} order line`}
                  />
                </div>
                <div className="w-full min-w-0 sm:w-20 sm:shrink-0">
                  <input type="text" aria-label={`Item ${index + 1} model number`} value={item.modelNumber || ''}
                    onChange={event => update(index, { modelNumber: event.target.value })} placeholder="Model"
                    disabled={rejected} className="order-line-control w-full rounded-lg border px-2 text-xs font-semibold" />
                </div>
                <div className="flex w-full min-w-0 flex-wrap items-center gap-1.5 sm:w-auto sm:flex-nowrap sm:shrink-0">
                  <div className="w-[4.25rem] sm:w-16">
                    <input type="number" min="1" aria-label={`Item ${index + 1} quantity`} value={item.quantity ?? ''} onChange={event => update(index, { quantity: Math.max(1, parseInt(event.target.value, 10) || 1) })} placeholder="Qty" disabled={rejected} className="order-line-control w-full px-1.5 text-center rounded-lg border text-xs font-bold" />
                  </div>
                  <div className="w-14 shrink-0">
                    <select aria-label={`Item ${index + 1} unit`} value={unit} onChange={event => update(index, { unit: event.target.value })} disabled={rejected} className="order-line-control w-full px-1.5 text-center rounded-lg border text-xs font-bold">
                      {units.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </div>
                  {showPriceFields && (
                    <div className="w-[4.5rem] shrink-0">
                      <input type="number" min="0" step="any" aria-label={`Item ${index + 1} quoted price`} value={item.quotedPrice !== undefined && item.quotedPrice !== null ? item.quotedPrice : ''} onChange={event => {
                        const value = event.target.value;
                        const price = value === '' ? undefined : Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : undefined;
                        update(index, { quotedPrice: price });
                      }} placeholder="₹ Price" disabled={rejected} className="order-line-control w-full px-1.5 text-center rounded-lg border text-xs font-bold" />
                    </div>
                  )}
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
