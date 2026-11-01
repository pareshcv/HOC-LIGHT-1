import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';

type SuggestionType = 'Finish' | 'Housing' | 'SKD';

type Suggestion = {
  value: string;
  supplyType: SuggestionType;
};

type Props = {
  supplyType?: string | null;
  value: string;
  onChange: (value: string) => void;
  searchValue?: string;
  onSelectSuggestion?: (value: string, supplyType: SuggestionType) => void;
  autoDetectSupplyType?: boolean;
  includeSupplyTypeOnSelect?: boolean;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
};

const normalizeType = (value?: string | null): SuggestionType | null => {
  const normalized = String(value || '').trim().toLowerCase();
  if (['finish', 'finished', 'finishing'].includes(normalized)) return 'Finish';
  if (normalized === 'housing' || normalized === 'house') return 'Housing';
  if (normalized === 'skd') return 'SKD';
  return null;
};

const normalizeText = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');

const OrderItemSuggestionInput: React.FC<Props> = ({
  supplyType,
  value,
  onChange,
  searchValue,
  onSelectSuggestion,
  autoDetectSupplyType = false,
  includeSupplyTypeOnSelect = false,
  disabled = false,
  required = false,
  placeholder,
  className,
  ariaLabel = 'Item description / technical specification'
}) => {
  const prefixMatch = value.trim().match(/^(finish(?:ed)?|housing|skd)\b/i);
  const resolvedType = normalizeType(supplyType) || normalizeType(prefixMatch?.[1]);
  const query = (searchValue ?? (prefixMatch
    ? value.trim().slice(prefixMatch[0].length).replace(/^[\s·•|:,-]+/, '')
    : value)).trim();
  const typesToSearch: SuggestionType[] = resolvedType
    ? [resolvedType]
    : autoDetectSupplyType ? ['Finish', 'Housing'] : [];

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [focused, setFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [addError, setAddError] = useState('');

  useEffect(() => {
    setSuggestions([]);
    setAddError('');
    if (query.length < 2 || typesToSearch.length === 0) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const results = await Promise.all(typesToSearch.map(async type => {
          const params = new URLSearchParams({ supplyType: type, q: query });
          const response = await fetch(`/api/crm/order-item-suggestions?${params}`, { signal: controller.signal });
          if (!response.ok) return [] as Suggestion[];
          const data = await response.json();
          return Array.isArray(data.suggestions)
            ? data.suggestions.map((item: unknown) => ({ value: String(item), supplyType: type }))
            : [];
        }));
        if (!controller.signal.aborted) setSuggestions(results.flat());
      } catch (error: any) {
        if (error?.name !== 'AbortError') setSuggestions([]);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, typesToSearch.join('|')]);

  const exactMatch = suggestions.some(item => normalizeText(item.value) === normalizeText(query));
  const showList = focused && !disabled && query.length >= 2 && (
    suggestions.length > 0 || (Boolean(resolvedType) && !exactMatch && !justAdded)
  );

  const selectSuggestion = (item: Suggestion) => {
    if (onSelectSuggestion) {
      onSelectSuggestion(item.value, item.supplyType);
    } else if (includeSupplyTypeOnSelect) {
      onChange(`${item.supplyType} · ${item.value}`);
    } else {
      onChange(item.value);
    }
    setFocused(false);
    setAddError('');
  };

  const addSuggestion = async () => {
    if (!resolvedType || query.length < 2 || saving || exactMatch) return;
    setSaving(true);
    setAddError('');
    try {
      const response = await fetch('/api/crm/order-item-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyType: resolvedType, value: query, source: 'manual' })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not add suggestion.');
      setSuggestions(current => current.some(item => item.supplyType === resolvedType && normalizeText(item.value) === normalizeText(query))
        ? current
        : [{ supplyType: resolvedType, value: query }, ...current].slice(0, 12));
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1800);
    } catch (error: any) {
      setAddError(error?.message || 'Could not add suggestion.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={className || 'relative flex-1 min-w-0'}>
      <input
        type="text"
        value={value}
        required={required}
        disabled={disabled}
        onChange={event => { onChange(event.target.value); setJustAdded(false); setAddError(''); }}
        onFocus={() => setFocused(true)}
        onBlur={() => window.setTimeout(() => setFocused(false), 140)}
        placeholder={placeholder || (supplyType ? 'Item description / specifications...' : 'Select supply type first')}
        title={!resolvedType && !autoDetectSupplyType ? 'Select Finish or Housing to unlock this field' : undefined}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showList}
        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed disabled:border-slate-200"
      />
      {showList && (
        <div className="absolute left-0 right-0 top-full z-[70] mt-1 max-h-56 overflow-y-auto rounded-lg border border-slate-200 bg-white p-1 shadow-xl">
          {suggestions.map((item, index) => (
            <button
              key={`${item.supplyType}-${item.value}-${index}`}
              type="button"
              onMouseDown={event => event.preventDefault()}
              onClick={() => selectSuggestion(item)}
              className="block w-full rounded-md px-2.5 py-2 text-left text-xs text-slate-800 hover:bg-blue-50 focus:bg-blue-50"
            >
              {autoDetectSupplyType && !resolvedType && <span className="mr-1 font-bold text-slate-500">{item.supplyType} ·</span>}
              {item.value}
            </button>
          ))}
          {resolvedType && !exactMatch && !justAdded && (
            <button
              type="button"
              disabled={saving}
              onMouseDown={event => event.preventDefault()}
              onClick={() => void addSuggestion()}
              className="mt-1 flex w-full items-center gap-1 rounded-md border-t border-slate-100 px-2.5 py-2 text-left text-[10px] font-bold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              <Plus className="h-3 w-3" /> {saving ? 'Adding…' : 'Add to suggestions'}
            </button>
          )}
        </div>
      )}
      {justAdded && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-semibold text-emerald-700">Added</span>}
      {addError && <span role="alert" className="absolute left-0 top-full z-[71] mt-1 rounded bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700">{addError}</span>}
    </div>
  );
};

export default OrderItemSuggestionInput;
