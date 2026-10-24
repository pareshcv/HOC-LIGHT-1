import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

type Props = {
  items: any[];
  onItemsChange: React.Dispatch<React.SetStateAction<any[]>>;
  showPriceFields: boolean;
  onShowPriceFieldsChange: (show: boolean) => void;
  title?: string;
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
  items, onItemsChange, showPriceFields, onShowPriceFieldsChange, title = 'Order Line Items'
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
  const removeRow = (index: number) => onItemsChange(previous => previous.filter((_, row) => row !== index));

  return (
    <section className="w-full min-w-0 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="font-extrabold text-xs text-slate-800 uppercase tracking-wide">{title} ({items.length})</h4>
        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 cursor-pointer bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold text-slate-800 select-none">
            <input
              type="checkbox"
              checked={showPriceFields}
              onChange={event => onShowPriceFieldsChange(event.target.checked)}
              className="w-4 h-4 accent-amber-600 cursor-pointer"
            />
            <span>Add / Edit Price</span>
          </label>
          <button type="button" onClick={addRow} className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 rounded-lg text-[11px] font-bold">
            <Plus className="w-3.5 h-3.5" /> Add New Row
          </button>
        </div>
      </div>

      <div className="w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/60">
        <div className="w-full min-w-0 divide-y divide-slate-200">
          {items.map((item, index) => {
            const supplyType = supplyTypeOf(item);
            const description = lineDescriptionOf(item);
            const unit = String(item.unit || 'Pcs');
            const units = DEFAULT_UNITS.includes(unit) ? DEFAULT_UNITS : [...DEFAULT_UNITS, unit];
            const rejected = Boolean(item.isRejected || item.status === 'rejected' || item.rejected);
            return (
              <div key={item.id || index} className={`p-2.5 space-y-2 lg:space-y-0 lg:grid lg:items-center lg:gap-2 ${showPriceFields ? 'lg:grid-cols-[2rem_7rem_minmax(0,1fr)_5rem_5.5rem_6rem_2.5rem]' : 'lg:grid-cols-[2rem_7rem_minmax(0,1fr)_5rem_5.5rem_2.5rem]'} ${rejected ? 'bg-rose-50/70' : 'bg-white'}`}>
                <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_2.75rem] items-center gap-2 lg:contents">
                  <span className="w-8 h-8 rounded-lg bg-slate-900 text-amber-400 font-mono font-black text-sm inline-flex items-center justify-center lg:col-start-1 lg:row-start-1">{index + 1}</span>
                  <select
                    aria-label={`Item ${index + 1} supply type`}
                    value={supplyType}
                    onChange={event => updateSupplyType(index, event.target.value)}
                    className="w-full min-w-0 px-3 py-2 lg:px-2 lg:py-1.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-black uppercase text-emerald-950 lg:col-start-2 lg:row-start-1"
                  >
                    <option value="">Select supply type</option>
                    <option value="Finish">Finish</option>
                    <option value="Housing">Housing</option>
                    {supplyType === 'SKD' && <option value="SKD" disabled>SKD (existing line)</option>}
                  </select>
                  <button type="button" aria-label={`Delete item ${index + 1}`} onClick={() => removeRow(index)} className={`w-10 h-10 lg:w-9 lg:h-9 inline-flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 ${showPriceFields ? 'lg:col-start-7' : 'lg:col-start-6'} lg:row-start-1`}>
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <input
                  type="text"
                  aria-label={`Item ${index + 1} order line`}
                  value={description}
                  onChange={event => updateDescription(index, event.target.value)}
                  placeholder="Item description / technical specification"
                  className={`w-full min-h-11 px-3 py-2.5 lg:min-h-0 lg:h-9 lg:px-2 lg:py-1 bg-white border rounded-xl text-sm lg:text-xs font-medium text-slate-900 lg:col-start-3 lg:row-start-1 ${rejected ? 'line-through opacity-60 border-rose-200' : 'border-slate-300 focus:border-amber-500 focus:ring-1 focus:ring-amber-400'}`}
                />

                <div className={`grid items-center gap-2 ${showPriceFields ? 'grid-cols-[minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1.2fr)] lg:contents' : 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:contents'}`}>
                  <input
                    type="number"
                    min="1"
                    aria-label={`Item ${index + 1} quantity`}
                    value={item.quantity ?? ''}
                    onChange={event => update(index, { quantity: Math.max(1, parseInt(event.target.value, 10) || 1) })}
                    className="w-full min-w-0 min-h-11 px-3 py-2.5 lg:min-h-0 lg:h-9 lg:px-2 lg:py-1 bg-white border border-slate-300 rounded-xl text-sm lg:text-xs font-mono font-bold text-slate-900 lg:col-start-4 lg:row-start-1"
                  />
                  <select
                    aria-label={`Item ${index + 1} unit`}
                    value={unit}
                    onChange={event => update(index, { unit: event.target.value })}
                    className="w-full min-w-0 min-h-11 px-3 py-2.5 lg:min-h-0 lg:h-9 lg:px-1.5 lg:py-1 bg-white border border-slate-300 rounded-xl text-sm lg:text-xs font-bold text-slate-800 lg:col-start-5 lg:row-start-1"
                  >
                    {units.map(option => <option key={option} value={option}>{option}</option>)}
                  </select>
                  {showPriceFields && (
                    <input
                      type="number"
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
                      className="w-full min-w-0 min-h-11 px-3 py-2.5 lg:min-h-0 lg:h-9 lg:px-1.5 lg:py-1 bg-amber-50 border border-amber-300 rounded-xl text-sm lg:text-xs font-mono font-bold text-amber-950 lg:col-start-6 lg:row-start-1"
                    />
                  )}
                </div>
              </div>
            );
          })}
          {items.length === 0 && <p className="p-4 text-center text-xs text-slate-500">No order lines yet. Add a row to continue.</p>}
        </div>
      </div>
    </section>
  );
};
