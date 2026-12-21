import { announceDropdownOpen, DROPDOWN_OPEN_EVENT } from '../../utils/dropdownCoordination';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../../utils/orderItemTax';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Percent, Plus } from 'lucide-react';
import { ORDER_SUPPLY_TYPES, SupplyType, resolveOrderItemSuggestionInput, tryNormalizeSupplyType } from '../../utils/universalOrderItemUtils';
import { DEFAULT_UNITS, getDefaultOrderUnit } from '../../utils/orderItemUnits';
import { useOrderSupplyTypes } from '../../utils/useOrderSupplyTypes';

type SuggestionType = SupplyType;

type Suggestion = {
  value: string;
  supplyType: SuggestionType;
  taxPercentage: ItemTaxPercentage;
  unit: string;
};

type DropdownPosition = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  placement: 'above' | 'below';
};

function getDropdownPosition(anchor: HTMLElement, desiredHeight: number, minWidth: number, preferAbove = false): DropdownPosition | null {
  const rect = anchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = (viewport?.offsetTop ?? 0) + 8;
  const left = (viewport?.offsetLeft ?? 0) + 8;
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16;
  const right = left + (viewport?.width ?? window.innerWidth) - 16;
  const gap = 4;
  if (!rect.width || rect.bottom <= top || rect.top >= bottom || right <= left) return null;
  const spaceAbove = Math.max(0, rect.top - top - gap);
  const spaceBelow = Math.max(0, bottom - rect.bottom - gap);
  const openAbove = preferAbove
    ? spaceAbove >= desiredHeight || spaceAbove >= spaceBelow
    : spaceBelow < desiredHeight && spaceAbove > spaceBelow;
  const maxHeight = Math.min(desiredHeight, openAbove ? spaceAbove : spaceBelow);
  if (!maxHeight) return null;
  const width = Math.min(Math.max(rect.width, minWidth), right - left);
  const bounds = { left: Math.min(Math.max(left, rect.left), right - width), width, maxHeight };
  return openAbove
    ? { ...bounds, bottom: window.innerHeight - rect.top + gap, placement: 'above' }
    : { ...bounds, top: rect.bottom + gap, placement: 'below' };
}

type Props = {
  supplyType?: string | null;
  value: string;
  onChange: (value: string) => void;
  searchValue?: string;
  onSelectSuggestion?: (value: string, supplyType: SuggestionType, taxPercentage: ItemTaxPercentage) => void;
  onUnitChange?: (value: string) => void;
  taxPercentage?: ItemTaxPercentage | null;
  onTaxPercentageChange?: (value: ItemTaxPercentage | null) => void;
  onEnterAfterSelect?: () => void;
  orderField?: string;
  autoDetectSupplyType?: boolean;
  includeSupplyTypeOnSelect?: boolean;
  disabled?: boolean;
  required?: boolean;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
};

const normalizeType = (value?: string | null): SuggestionType | null =>
  tryNormalizeSupplyType(value);

const normalizeText = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');
const SUGGESTION_RESPONSE_CACHE_TTL_MS = 30_000;
const suggestionResponseCache = new Map<string, { loadedAt: number; items: Suggestion[] }>();

const OrderItemSuggestionInput: React.FC<Props> = ({
  supplyType,
  value,
  onChange,
  searchValue,
  onSelectSuggestion,
  onUnitChange,
  taxPercentage,
  onTaxPercentageChange,
  onEnterAfterSelect,
  orderField,
  autoDetectSupplyType = false,
  includeSupplyTypeOnSelect = false,
  disabled = false,
  required = false,
  placeholder,
  className,
  inputClassName = '',
  ariaLabel = 'Item description / technical specification'
}) => {
  const orderSupplyTypes = useOrderSupplyTypes();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const taxButtonRef = useRef<HTMLButtonElement | null>(null);
  const taxDropdownRef = useRef<HTMLDivElement | null>(null);
  const unitButtonRef = useRef<HTMLButtonElement | null>(null);
  const unitDropdownRef = useRef<HTMLDivElement | null>(null);
  const dismissedByOutsideRef = useRef(false);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resolvedInput = resolveOrderItemSuggestionInput(value, supplyType);
  const resolvedType = normalizeType(supplyType) || normalizeType(resolvedInput.prefixType);
  const query = (searchValue ?? resolvedInput.query).trim();
  const typesToSearch: SuggestionType[] = resolvedType
    ? [resolvedType]
     : autoDetectSupplyType ? orderSupplyTypes as SuggestionType[] : [];

  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const onUnitChangeRef = useRef(onUnitChange);
  const [focused, setFocused] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropdownPos, setDropdownPos] = useState<DropdownPosition | null>(null);
  const [saving, setSaving] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [addError, setAddError] = useState('');
  const [newSuggestionTax, setNewSuggestionTax] = useState('');
  const [newSuggestionUnit, setNewSuggestionUnit] = useState('');
  const [taxMenuOpen, setTaxMenuOpen] = useState(false);
  const [taxDropdownPos, setTaxDropdownPos] = useState<DropdownPosition | null>(null);
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [unitDropdownPos, setUnitDropdownPos] = useState<DropdownPosition | null>(null);
  const gstRates: ItemTaxPercentage[] = [5, 18];

  useEffect(() => {
    onUnitChangeRef.current = onUnitChange;
  }, [onUnitChange]);

  useEffect(() => {
    const closeOther = (event: Event) => {
      const owner = (event as CustomEvent<{ owner: Element }>).detail?.owner;
      if (!owner || !containerRef.current?.contains(owner)) {
        setFocused(false);
        setTaxMenuOpen(false);
        setUnitMenuOpen(false);
      }
    };
    window.addEventListener(DROPDOWN_OPEN_EVENT, closeOther);
    return () => window.removeEventListener(DROPDOWN_OPEN_EVENT, closeOther);
  }, []);

  const openSuggestions = () => {
    if (dismissedByOutsideRef.current) return;
    announceDropdownOpen(containerRef.current);
    setFocused(true);
  };

  const updateTaxDropdownPosition = useCallback(() => {
    const button = taxButtonRef.current;
    setTaxDropdownPos(button ? getDropdownPosition(button, 200, 160, true) : null);
  }, []);

  useLayoutEffect(() => {
    if (!taxMenuOpen) {
      setTaxDropdownPos(null);
      return;
    }
    updateTaxDropdownPosition();
    const handleReposition = () => updateTaxDropdownPosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('scroll', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('scroll', handleReposition);
    };
  }, [taxMenuOpen, updateTaxDropdownPosition]);

  const updateUnitDropdownPosition = useCallback(() => {
    const button = unitButtonRef.current;
    setUnitDropdownPos(button ? getDropdownPosition(button, Math.min(240, DEFAULT_UNITS.length * 36 + 8), 112, true) : null);
  }, []);

  useLayoutEffect(() => {
    if (!unitMenuOpen) { setUnitDropdownPos(null); return; }
    updateUnitDropdownPosition();
    const handleReposition = () => updateUnitDropdownPosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('scroll', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('scroll', handleReposition);
    };
  }, [unitMenuOpen, updateUnitDropdownPosition]);

  useEffect(() => {
    if (!taxMenuOpen) return;
    const closeTaxMenuOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target || taxButtonRef.current?.contains(target) || taxDropdownRef.current?.contains(target)) return;
      setTaxMenuOpen(false);
    };
    document.addEventListener('mousedown', closeTaxMenuOutside, true);
    document.addEventListener('touchstart', closeTaxMenuOutside, true);
    return () => {
      document.removeEventListener('mousedown', closeTaxMenuOutside, true);
      document.removeEventListener('touchstart', closeTaxMenuOutside, true);
    };
  }, [taxMenuOpen]);

  useEffect(() => {
    if (!unitMenuOpen) return;
    const closeUnitMenuOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (!target || unitButtonRef.current?.contains(target) || unitDropdownRef.current?.contains(target)) return;
      setUnitMenuOpen(false);
    };
    document.addEventListener('mousedown', closeUnitMenuOutside, true);
    document.addEventListener('touchstart', closeUnitMenuOutside, true);
    return () => {
      document.removeEventListener('mousedown', closeUnitMenuOutside, true);
      document.removeEventListener('touchstart', closeUnitMenuOutside, true);
    };
  }, [unitMenuOpen]);

  const exactMatch = suggestions.some(item => normalizeText(item.value) === normalizeText(query));
  useEffect(() => {
    if (!resolvedType || query.length < 2) return;
    const exactSuggestion = suggestions.find(item => normalizeText(item.value) === normalizeText(query));
    if (exactSuggestion) onUnitChangeRef.current?.(exactSuggestion.unit);
  }, [suggestions, query, resolvedType]);
  const canShowAdd = Boolean(resolvedType) && !exactMatch && suggestions.length === 0 && !justAdded;
  const showList = focused && !disabled && query.length >= 2 && (suggestions.length > 0 || canShowAdd);
  const totalOptions = suggestions.length + (canShowAdd ? 1 : 0);

  useEffect(() => {
    if (!showList) {
      setActiveIndex(-1);
      return;
    }
    setActiveIndex(suggestions.length > 0 ? 0 : (canShowAdd ? 0 : -1));
  }, [showList, suggestions, canShowAdd]);

  useEffect(() => {
    if (!showList || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, showList]);

  const updateDropdownPosition = useCallback(() => {
    const inputEl = inputRef.current;
    if (!inputEl) return;
    const desiredHeight = Math.min(248, Math.max(96, totalOptions * 36 + 16));
    setDropdownPos(getDropdownPosition(inputEl, desiredHeight, 180));
  }, [totalOptions]);

  useLayoutEffect(() => {
    if (!showList || !canShowAdd) {
      setTaxMenuOpen(false);
      setUnitMenuOpen(false);
    }
  }, [showList, canShowAdd]);

  useLayoutEffect(() => {
    if (!showList) {
      setDropdownPos(null);
      return;
    }
    updateDropdownPosition();
    const handleReposition = () => updateDropdownPosition();
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('resize', handleReposition);
    window.visualViewport?.addEventListener('scroll', handleReposition);
    return () => {
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('resize', handleReposition);
      window.visualViewport?.removeEventListener('scroll', handleReposition);
    };
  }, [showList, updateDropdownPosition]);

  useEffect(() => {
    if (!focused) return;
    const handlePointerDownOutside = (event: Event) => {
      const target = event.target as Node | null;
      if (!target) return;
      const inContainer = Boolean(containerRef.current?.contains(target));
      const inDropdown = Boolean(dropdownRef.current?.contains(target));
      const inTaxButton = Boolean(taxButtonRef.current?.contains(target));
      const inTaxDropdown = Boolean(taxDropdownRef.current?.contains(target));
      const inUnitButton = Boolean(unitButtonRef.current?.contains(target));
      const inUnitDropdown = Boolean(unitDropdownRef.current?.contains(target));
      if (!inContainer && !inDropdown && !inTaxButton && !inTaxDropdown && !inUnitButton && !inUnitDropdown) {
        dismissedByOutsideRef.current = true;
        setFocused(false);
        setTaxMenuOpen(false);
        setUnitMenuOpen(false);
      }
    };
    const handleKeyDownGlobal = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        dismissedByOutsideRef.current = true;
        setFocused(false);
        setTaxMenuOpen(false);
        setUnitMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDownOutside, true);
    document.addEventListener('touchstart', handlePointerDownOutside, true);
    document.addEventListener('focusin', handlePointerDownOutside, true);
    document.addEventListener('keydown', handleKeyDownGlobal, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDownOutside, true);
      document.removeEventListener('touchstart', handlePointerDownOutside, true);
      document.removeEventListener('focusin', handlePointerDownOutside, true);
      document.removeEventListener('keydown', handleKeyDownGlobal, true);
    };
  }, [focused]);

  useEffect(() => {
    setAddError('');
    if (query.length < 2 || typesToSearch.length === 0) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const results = await Promise.all(typesToSearch.map(async type => {
          const cacheKey = `${type}|${normalizeText(query)}`;
          const cached = suggestionResponseCache.get(cacheKey);
          if (cached && Date.now() - cached.loadedAt < SUGGESTION_RESPONSE_CACHE_TTL_MS) return cached.items;
          if (cached) suggestionResponseCache.delete(cacheKey);
          const params = new URLSearchParams({ supplyType: type, q: query });
          const response = await fetch(`/api/crm/order-item-suggestions?${params}`, { signal: controller.signal });
          if (!response.ok) return [] as Suggestion[];
          const data = await response.json();
          const found = Array.isArray(data.suggestions)
            ? data.suggestions.map((item: any) => ({
                value: String(typeof item === 'string' ? item : item?.value || ''),
                supplyType: type,
                taxPercentage: parseItemTaxPercentage(item?.taxPercentage) ?? getDefaultItemTaxPercentage(item?.value || item),
                unit: String(item?.unit || getDefaultOrderUnit(type, item?.value || item))
              })).filter(item => item.value)
            : [];
          if (suggestionResponseCache.size >= 200) {
            const oldestKey = suggestionResponseCache.keys().next().value;
            if (oldestKey) suggestionResponseCache.delete(oldestKey);
          }
          suggestionResponseCache.set(cacheKey, { loadedAt: Date.now(), items: found });
          return found;
        }));
        if (!controller.signal.aborted) setSuggestions(results.flat());
      } catch (error: any) {
        if (error?.name !== 'AbortError') setSuggestions([]);
      }
    }, 300);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, typesToSearch.join('|')]);

  const selectSuggestion = (item: Suggestion) => {
    if (onSelectSuggestion) {
      onSelectSuggestion(item.value, item.supplyType, item.taxPercentage);
      onTaxPercentageChange?.(item.taxPercentage);
    } else if (includeSupplyTypeOnSelect) {
      onChange(`${item.supplyType} · ${item.value}`);
    } else {
      onChange(item.value);
      onTaxPercentageChange?.(item.taxPercentage);
    }
    onUnitChange?.(item.unit);
    setFocused(false);
    setActiveIndex(-1);
    setAddError('');
  };

  const addSuggestion = async () => {
    if (!resolvedType || query.length < 2 || saving || exactMatch || !gstRates.some(rate => String(rate) === newSuggestionTax) || !DEFAULT_UNITS.includes(newSuggestionUnit)) return;
    setSaving(true);
    setAddError('');
    try {
      const response = await fetch('/api/crm/order-item-suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyType: resolvedType, value: query, taxPercentage: Number(newSuggestionTax), unit: newSuggestionUnit, source: 'manual' })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not add suggestion.');
      setSuggestions(current => current.some(item => item.supplyType === resolvedType && normalizeText(item.value) === normalizeText(query))
        ? current
        : [{ supplyType: resolvedType, value: query, taxPercentage: Number(newSuggestionTax) as ItemTaxPercentage, unit: newSuggestionUnit }, ...current]);
      onTaxPercentageChange?.(Number(newSuggestionTax) as ItemTaxPercentage);
      onUnitChange?.(newSuggestionUnit);
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 1800);
    } catch (error: any) {
      setAddError(error?.message || 'Could not add suggestion.');
    } finally {
      setSaving(false);
    }
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      if (!showList) {
        openSuggestions();
        return;
      }
      if (totalOptions > 0) {
        event.preventDefault();
        setActiveIndex(prev => (prev < 0 || prev >= totalOptions - 1 ? 0 : prev + 1));
      }
      return;
    }

    if (event.key === 'ArrowUp') {
      if (!showList) {
        setFocused(true);
        return;
      }
      if (totalOptions > 0) {
        event.preventDefault();
        setActiveIndex(prev => (prev <= 0 ? totalOptions - 1 : prev - 1));
      }
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      if (showList && activeIndex >= 0 && activeIndex < totalOptions) {
        if (activeIndex < suggestions.length) {
          selectSuggestion(suggestions[activeIndex]);
          window.requestAnimationFrame(() => onEnterAfterSelect?.());
        } else if (canShowAdd) {
          void addSuggestion();
        }
      } else {
        onEnterAfterSelect?.();
      }
      return;
    }

    if (event.key === 'Escape' && showList) {
      event.preventDefault();
      event.stopPropagation();
      setFocused(false);
      return;
    }

    if (event.key === 'Backspace' || event.key === 'Delete' || event.key.length === 1) {
      dismissedByOutsideRef.current = false;
      setFocused(true);
    }
  };

  const dropdownPortal = showList && dropdownPos && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={dropdownRef}
          role="listbox"
          aria-label={`${ariaLabel} suggestions`}
          data-suggestion-dropdown="true"
          data-placement={dropdownPos.placement}
          style={{
            position: 'fixed',
            zIndex: 9999,
            left: `${dropdownPos.left}px`,
            width: `${dropdownPos.width}px`,
            maxHeight: `${dropdownPos.maxHeight}px`,
            ...(dropdownPos.placement === 'above'
              ? { bottom: `${dropdownPos.bottom}px` }
              : { top: `${dropdownPos.top}px` })
          }}
          className="overflow-y-auto overscroll-contain touch-pan-y rounded-xl border p-1 shadow-2xl"
        >
          {suggestions.map((item, index) => {
            const isActive = activeIndex === index;
            return (
              <button
                key={`${item.supplyType}-${item.value}-${index}`}
                ref={el => { optionRefs.current[index] = el; }}
                type="button"
                role="option"
                aria-selected={isActive}
                data-suggestion-option="true"
                data-active={isActive ? 'true' : 'false'}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={event => event.preventDefault()}
                onClick={() => selectSuggestion(item)}
                className="block w-full rounded-lg px-2.5 py-2 text-left text-xs font-semibold transition-colors cursor-pointer"
              >
                {autoDetectSupplyType && !resolvedType && <span className="mr-1 font-bold opacity-75">{item.supplyType} ·</span>}
                <span>{item.value}</span>
              </button>
            );
          })}
          {resolvedType && !exactMatch && suggestions.length > 0 && <p className="border-t px-2.5 py-2 text-[10px] font-semibold text-amber-800">Similar saved items are shown above. Select one to avoid a duplicate suggestion.</p>}
          {canShowAdd && (
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-1.5 border-t px-2 py-2">
              <div className="relative min-w-0 text-[10px] font-semibold">
                <span className="mb-1 flex items-center gap-1 whitespace-nowrap">Tax <Percent aria-hidden="true" className="h-3 w-3" /></span>
                <button ref={taxButtonRef} type="button" aria-label="Choose GST tax rate for new suggestion" aria-expanded={taxMenuOpen}
                  onMouseDown={event => event.stopPropagation()}
                  onClick={() => { setUnitMenuOpen(false); setTaxMenuOpen(open => !open); }}
                  className="flex min-h-8 w-full items-center justify-between gap-1 whitespace-nowrap rounded-md border bg-white px-2 py-1 text-xs text-slate-900">
                  <span className="flex items-center gap-1 whitespace-nowrap">{newSuggestionTax ? `${newSuggestionTax}%` : <>Select</>}</span><span aria-hidden="true">⌄</span>
                </button>

              </div>
              <div className="relative min-w-0 text-[9px] font-semibold">
                <span className="mb-1 block whitespace-nowrap">Unit</span>
                <button ref={unitButtonRef} type="button" aria-label="Choose unit for new suggestion" aria-expanded={unitMenuOpen}
                  onMouseDown={event => event.stopPropagation()}
                  onClick={() => { setTaxMenuOpen(false); setUnitMenuOpen(open => !open); }}
                  className="flex min-h-8 w-full items-center justify-between gap-1 whitespace-nowrap rounded-md border bg-white px-2 py-1 text-xs text-slate-900">
                  <span className="truncate">{newSuggestionUnit || "Select"}</span><span aria-hidden="true">⌄</span>
                </button>
              </div>
              <button
                ref={el => { optionRefs.current[suggestions.length] = el; }}
                type="button"
                role="option"
                aria-selected={activeIndex === suggestions.length}
                data-suggestion-add="true"
                data-active={activeIndex === suggestions.length ? 'true' : 'false'}
                disabled={saving || !gstRates.some(rate => String(rate) === newSuggestionTax) || !DEFAULT_UNITS.includes(newSuggestionUnit)}
                onMouseEnter={() => setActiveIndex(suggestions.length)}
                onMouseDown={event => event.preventDefault()}
                onClick={() => void addSuggestion()}
                className={`flex min-h-8 items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2 py-1 text-center text-[10px] font-bold transition-colors ${gstRates.some(rate => String(rate) === newSuggestionTax) && DEFAULT_UNITS.includes(newSuggestionUnit) ? 'border-slate-800 bg-slate-800 text-white hover:bg-slate-700' : 'border-slate-300 bg-slate-100 text-slate-500'} disabled:opacity-50`}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" />
                <span>{saving ? 'Adding…' : 'Add to List'}</span>
              </button>
            </div>
          )}
        </div>,
        document.body
      )
    : null;

  const taxDropdownPortal = showList && canShowAdd && dropdownPos && taxMenuOpen && taxDropdownPos && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={taxDropdownRef}
          role="listbox"
          aria-label="GST tax rates"
          data-tax-dropdown="true"
          data-placement={taxDropdownPos.placement}
          style={{
            position: 'fixed',
            zIndex: 10001,
            left: taxDropdownPos.left + 'px',
            width: taxDropdownPos.width + 'px',
            maxHeight: taxDropdownPos.maxHeight + 'px',
            ...(taxDropdownPos.placement === 'above'
              ? { bottom: taxDropdownPos.bottom + 'px' }
              : { top: taxDropdownPos.top + 'px' })
          }}
          className="overflow-y-auto overscroll-contain touch-pan-y rounded-lg border bg-white p-1 shadow-2xl"
        >
          {gstRates.map(rate => <button key={rate} type="button" role="option" aria-selected={newSuggestionTax === String(rate)}
            onMouseDown={event => event.preventDefault()} onClick={() => { setNewSuggestionTax(String(rate)); setTaxMenuOpen(false); }}
            className={'block w-full rounded-md px-2 py-2 text-left text-xs ' + (newSuggestionTax === String(rate) ? 'bg-slate-800 text-white' : 'text-slate-900 hover:bg-slate-100')}>{rate}%</button>)}
        </div>,
        document.body
      )
    : null;

  const unitDropdownPortal = showList && canShowAdd && dropdownPos && unitMenuOpen && unitDropdownPos && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={unitDropdownRef}
          role="listbox"
          aria-label="Suggestion units"
          data-unit-dropdown="true"
          data-placement={unitDropdownPos.placement}
          style={{
            position: 'fixed',
            zIndex: 10001,
            left: unitDropdownPos.left + 'px',
            width: unitDropdownPos.width + 'px',
            maxHeight: unitDropdownPos.maxHeight + 'px',
            ...(unitDropdownPos.placement === 'above'
              ? { bottom: unitDropdownPos.bottom + 'px' }
              : { top: unitDropdownPos.top + 'px' })
          }}
          className="overflow-y-auto overscroll-contain touch-pan-y rounded-lg border bg-white p-1 shadow-2xl"
        >
          {DEFAULT_UNITS.map(unit => <button key={unit} type="button" role="option" aria-selected={newSuggestionUnit === unit}
            onMouseDown={event => event.preventDefault()} onClick={() => { setNewSuggestionUnit(unit); setUnitMenuOpen(false); }}
            className={'block w-full rounded-md px-2 py-2 text-left text-xs ' + (newSuggestionUnit === unit ? 'bg-slate-800 text-white' : 'text-slate-900 hover:bg-slate-100')}>{unit}</button>)}
        </div>,
        document.body
      )
    : null;

  return (
    <div ref={containerRef} className={className || 'relative flex-1 min-w-0'}>
      <input
        ref={inputRef}
        data-order-field={orderField}
        type="text"
        value={value}
        required={required}
        disabled={disabled}
        onChange={event => {
          onChange(event.target.value);
          setNewSuggestionTax('');
          setNewSuggestionUnit('');
          setTaxMenuOpen(false);
          setUnitMenuOpen(false);
          onTaxPercentageChange?.(null);
          dismissedByOutsideRef.current = false;
          setFocused(true);
          setJustAdded(false);
          setAddError('');
        }}
        onFocus={openSuggestions}
        onClick={openSuggestions}
        onKeyDown={handleInputKeyDown}
        placeholder={placeholder || (supplyType ? 'Item description / specifications...' : 'Select supply type first')}
        title={!resolvedType && !autoDetectSupplyType ? 'Select a Supply Type to unlock suggestions' : undefined}
        autoComplete="off"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showList}
        className={`order-line-control w-full px-2.5 rounded-lg border text-xs focus:outline-hidden focus:ring-1 focus:ring-amber-500 font-medium disabled:cursor-not-allowed ${inputClassName}`}
      />
      {dropdownPortal}
      {taxDropdownPortal}
      {unitDropdownPortal}
      {justAdded && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-semibold text-emerald-700">Added</span>}
      {addError && <span role="alert" className="absolute left-0 top-full z-[71] mt-1 rounded bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700">{addError}</span>}
    </div>
  );
};

export default OrderItemSuggestionInput;
