import './OrderItemSuggestionsManager.css';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Download, RefreshCw, Upload, Save, ListFilter, Plus, Trash2, Copy, Search } from 'lucide-react';
import { ORDER_SUPPLY_TYPES, tryNormalizeSupplyType } from '../../utils/universalOrderItemUtils';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../../utils/orderItemTax';
import { refreshOrderSupplyTypes } from '../../utils/useOrderSupplyTypes';
import { DEFAULT_UNITS, getDefaultOrderUnit, normalizeOrderUnit } from '../../utils/orderItemUnits';

type SuggestionType = string;
type ImportRow = { id?: string; supplyType: SuggestionType; value: string; taxPercentage: ItemTaxPercentage; unit?: string };
type ManagedRow = { draftId?: number; inferredParentHousing?: { id: string; value: string }; id?: string; originalId?: string; supplyType: SuggestionType; value: string; taxPercentage: ItemTaxPercentage; unit: string; parentHousingId?: string; parentHousingValue?: string; customFields: Record<string, string>; original?: { id: string; supplyType: string; value: string; taxPercentage: number; unit: string; parentHousingId?: string; parentHousingValue?: string; customFields: Record<string, string> } };
type CustomColumn = { key: string; label: string; position: number };

const SHOW_ALL_ITEMS = '__SHOW_ALL_ITEMS__';

const FILE_SLUG_BY_CATEGORY: Record<string, string> = {
  Housing: 'housing',
  Finish: 'finish',
  Strip: 'strip',
  SMPS: 'smps',
  'Chip & PCB': 'chip-pcb',
  Driver: 'driver',
  'Extra Item': 'extra-item'
};

const csvCell = (value: unknown) => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const parseCsv = (text: string): string[][] => {
  const source = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"' && cell.length === 0) {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && source[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some(value => value.trim())) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error('CSV file has an unclosed quote.');
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some(value => value.trim())) rows.push(row);
  }
  return rows;
};

const normalized = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('en');

const housingMatchKey = (value: string) => normalized(value)
  .replace(/^\s*(finish|housing)\b\s*/i, '')
  .replace(/\b(?:3000k|3500k|4000k|5000k|5700k|6000k|6500k|2700k|3k|4k|5k|6k|ww|nw|cw|daylight|warm\s+white|natural\s+white|cool\s+white|3\s*in\s*1|tunable|dnt|rgb)\b/gi, ' ')
  .replace(/\s+/g, ' ').trim();

type ViewportDropdownPosition = { top?: number; bottom?: number; left: number; width: number; maxHeight: number; placement: 'above' | 'below' };

function getViewportDropdownPosition(anchor: HTMLElement, optionCount: number): ViewportDropdownPosition | null {
  const rect = anchor.getBoundingClientRect();
  const viewport = window.visualViewport;
  const top = (viewport?.offsetTop ?? 0) + 8;
  const left = (viewport?.offsetLeft ?? 0) + 8;
  const bottom = top + (viewport?.height ?? window.innerHeight) - 16;
  const right = left + (viewport?.width ?? window.innerWidth) - 16;
  const gap = 4;
  if (!rect.width || rect.bottom <= top || rect.top >= bottom) return null;
  const desiredHeight = Math.min(240, optionCount * 36 + 8);
  const spaceAbove = Math.max(0, rect.top - top - gap);
  const spaceBelow = Math.max(0, bottom - rect.bottom - gap);
  const openAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
  const maxHeight = Math.min(desiredHeight, openAbove ? spaceAbove : spaceBelow);
  if (!maxHeight) return null;
  const width = Math.min(Math.max(rect.width, 112), right - left);
  const bounds = { left: Math.min(Math.max(left, rect.left), right - width), width, maxHeight };
  return openAbove
    ? { ...bounds, bottom: window.innerHeight - rect.top + gap, placement: 'above' }
    : { ...bounds, top: rect.bottom + gap, placement: 'below' };
}

const ViewportSelect: React.FC<{
  value: string;
  options: string[];
  ariaLabel: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}> = ({ value, options, ariaLabel, disabled = false, onChange }) => {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<ViewportDropdownPosition | null>(null);

  useLayoutEffect(() => {
    if (!open) { setPosition(null); return; }
    const update = () => setPosition(buttonRef.current ? getViewportDropdownPosition(buttonRef.current, options.length) : null);
    update();
    window.addEventListener('scroll', update, true);
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    window.visualViewport?.addEventListener('scroll', update);
    return () => {
      window.removeEventListener('scroll', update, true);
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (target && (buttonRef.current?.contains(target) || menuRef.current?.contains(target))) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', closeOutside, true);
    document.addEventListener('touchstart', closeOutside, true);
    return () => {
      document.removeEventListener('mousedown', closeOutside, true);
      document.removeEventListener('touchstart', closeOutside, true);
    };
  }, [open]);

  const menu = open && position && typeof document !== 'undefined'
    ? createPortal(
        <div ref={menuRef} role="listbox" aria-label={ariaLabel} data-placement={position.placement}
          style={{ position: 'fixed', zIndex: 10050, left: position.left, width: position.width, maxHeight: position.maxHeight,
            ...(position.placement === 'above' ? { bottom: position.bottom } : { top: position.top }) }}
          data-theme-surface-level="3" className="overflow-y-auto overscroll-contain rounded-md border border-slate-400 bg-white p-1 shadow-xl">
          {options.map(option => <button key={option} type="button" role="option" aria-selected={option === value}
            onMouseDown={event => event.preventDefault()}
            onClick={() => { onChange(option); setOpen(false); }}
            className={'block w-full rounded px-2 py-2 text-left text-xs ' + (option === value ? 'bg-slate-800 text-white' : 'text-slate-900 hover:bg-slate-100')}>{option}</button>)}
        </div>,
        document.body
      )
    : null;

  return <><button ref={buttonRef} type="button" role="combobox" aria-label={ariaLabel} aria-expanded={open} disabled={disabled}
    onClick={() => setOpen(current => !current)}
    className="flex h-4 w-full items-center justify-between gap-1 rounded-none border-0 bg-transparent px-1 py-0 text-left text-[10px] text-black disabled:bg-white">
    <span className="truncate">{value}</span><ChevronDown aria-hidden="true" className="h-3 w-3 shrink-0" />
  </button>{menu}</>;
};

export const OrderItemSuggestionsManager: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<SuggestionType>('Housing');
  const [supplyTypes, setSupplyTypes] = useState<string[]>([...ORDER_SUPPLY_TYPES]);
  const [busyAction, setBusyAction] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [managedRows, setManagedRows] = useState<ManagedRow[]>([]);
  const [customColumns, setCustomColumns] = useState<CustomColumn[]>([]);
  const [housingRows, setHousingRows] = useState<Array<{id: string; value: string}>>([]);
  const nextDraftId = useRef(0);
  const draftDescriptionRef = useRef<HTMLInputElement>(null);
  const [focusedDraftId, setFocusedDraftId] = useState<number>();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loadedCategory, setLoadedCategory] = useState<SuggestionType | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [sourceModel, setSourceModel] = useState('');
  const [targetModel, setTargetModel] = useState('');
  const [rowSearch, setRowSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [taxFilter, setTaxFilter] = useState('');

  const rowKey = (row: ManagedRow) => row.originalId ? `saved:${row.originalId}` : `new:${row.draftId}`;
  const selectedRows = managedRows.filter(row => selectedRowKeys.includes(rowKey(row)));
  const allRowsSelected = managedRows.length > 0 && managedRows.every(row => selectedRowKeys.includes(rowKey(row)));
  const displayedRows = managedRows.map((row, index) => ({ row, index })).filter(({ row }) =>
    !row.originalId || (
      (!typeFilter || row.supplyType === typeFilter) &&
      (!taxFilter || String(row.taxPercentage) === taxFilter) &&
      (!rowSearch.trim() || [row.id, row.supplyType, row.value, row.parentHousingId].join(' ').toLocaleLowerCase('en').includes(rowSearch.trim().toLocaleLowerCase('en')))
    )
  );

  useEffect(() => {
    if (focusedDraftId === undefined || busyAction) return;
    const input = draftDescriptionRef.current;
    input?.scrollIntoView({ block: 'center', inline: 'nearest' });
    input?.focus({ preventScroll: true });
    setFocusedDraftId(undefined);
  }, [focusedDraftId, busyAction]);

  const fetchManagedRows = async (category: SuggestionType): Promise<ManagedRow[]> => {
    const categories = category === SHOW_ALL_ITEMS ? supplyTypes : [category];
    const results = await Promise.all(categories.map(async supplyType => {
      const response = await fetch(`/api/crm/admin/order-item-suggestions?supplyType=${encodeURIComponent(supplyType)}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.suggestions)) throw new Error(data.error || `Could not load ${supplyType} suggestions.`);
      return data.suggestions.map((item: any) => {
        const row: ManagedRow = { id: String(item.id), originalId: String(item.id), supplyType: String(item.supplyType || supplyType), value: String(item.value || ''), taxPercentage: parseItemTaxPercentage(item.taxPercentage) ?? getDefaultItemTaxPercentage(item.value), unit: normalizeOrderUnit(item.unit, getDefaultOrderUnit(item.supplyType || supplyType, item.value)), parentHousingId: item.parentHousingId, parentHousingValue: String(item.parentHousingValue || item.customFields?.__parentHousingText || ''), customFields: Object.fromEntries(Object.entries(item.customFields || {}).filter(([key]) => key !== '__parentHousingText' && key !== '__orderUnit').map(([key, value]) => [key, String(value ?? '')])) };
        row.original = { id: row.id!, supplyType: row.supplyType, value: row.value, taxPercentage: Number(item.taxPercentage ?? row.taxPercentage), unit: row.unit, parentHousingId: row.parentHousingId, parentHousingValue: row.parentHousingValue || '', customFields: { ...row.customFields } };
        return row;
      });
    }));
    const rows = results.flat();
    let housings: Array<{ id: string; value: string }> = rows.filter(row => row.supplyType === 'Housing').map(row => ({ id: String(row.id || ''), value: row.value }));
    if (!housings.length && rows.some(row => row.supplyType === 'Finish')) {
      const response = await fetch('/api/crm/admin/order-item-suggestions?supplyType=Housing');
      const data = await response.json();
      if (response.ok && Array.isArray(data.suggestions)) housings = data.suggestions.map((item: any) => ({ id: String(item.id), value: String(item.value || '') }));
    }
    if (rows.some(row => row.supplyType === 'Finish')) {
      setHousingRows(housings.map(row => ({ id: String(row.id), value: String(row.value || '') })));
      const byKey = new Map<string, Array<{ id: string; value: string }>>();
      for (const housing of housings) {
        const key = housingMatchKey(housing.value);
        if (!key) continue;
        byKey.set(key, [...(byKey.get(key) || []), housing]);
      }
      for (const row of rows) {
        if (row.supplyType !== 'Finish' || row.parentHousingId || row.parentHousingValue) continue;
        const matches = byKey.get(housingMatchKey(row.value)) || [];
        if (matches.length === 1) {
          row.inferredParentHousing = matches[0];
          row.parentHousingId = matches[0].id;
          row.parentHousingValue = matches[0].value;
        }
      }
    }
    return rows;
  };

  const loadManagedRows = async () => {
    setBusyAction('load'); setMessage(''); setIsError(false);
    try {
      setManagedRows(await fetchManagedRows(selectedCategory));
      setSelectedRowKeys([]);
      setSourceModel('');
      setLoadedCategory(selectedCategory);
    } catch (error: any) {
      setMessage(error?.message || 'Could not load suggestions.');
      setIsError(true);
    } finally { setBusyAction(''); }
  };

  const addManagedRow = async () => {
    const draftId = ++nextDraftId.current;
    const supplyType = selectedCategory === SHOW_ALL_ITEMS ? (typeFilter || supplyTypes[0]) : selectedCategory;
    if (!supplyType) return;

    setMessage('');
    setIsError(false);
    const draft: ManagedRow = { draftId, supplyType, value: '', taxPercentage: 18, unit: getDefaultOrderUnit(supplyType, ''), customFields: {} };
    if (loadedCategory === selectedCategory) {
      setManagedRows(rows => [...rows, draft]);
      setFocusedDraftId(draftId);
      return;
    }

    setBusyAction('add-row');
    try {
      const rows = await fetchManagedRows(selectedCategory);
      setManagedRows([...rows, draft]);
      setLoadedCategory(selectedCategory);
      setSelectedRowKeys([]);
      setFocusedDraftId(draftId);
    } catch (error: any) {
      setMessage(error?.message || 'Could not load suggestions to add a row.');
      setIsError(true);
    } finally {
      setBusyAction('');
    }
  };

  const deleteSelectedRows = async () => {
    if (!selectedRows.length) return;
    if (!window.confirm(`Delete ${selectedRows.length} selected suggestion row(s)? This cannot be undone.`)) return;
    setBusyAction('delete-selected'); setMessage(''); setIsError(false);
    const selectedKeys = new Set(selectedRowKeys);
    const ids = selectedRows.flatMap(row => row.originalId ? [row.originalId] : []);
    try {
      if (ids.length) {
        const response = await fetch('/api/crm/admin/order-item-suggestions/selected', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'Could not delete selected suggestions.');
      }
      setManagedRows(rows => rows.filter(row => !selectedKeys.has(rowKey(row))));
      setSelectedRowKeys([]);
      setSourceModel('');
      setMessage(`${selectedRows.length} selected row(s) deleted.`);
    } catch (error: any) {
      setMessage(error?.message || 'Could not delete selected suggestions.');
      setIsError(true);
    } finally { setBusyAction(''); }
  };

  const cloneSelectedRows = async () => {
    if (!selectedRows.length) return;
    if (selectedRows.length > 500) { setMessage('Select no more than 500 rows at a time.'); setIsError(true); return; }
    if (selectedRows.some(row => !row.originalId)) {
      setMessage('Save new rows before copying their variants.');
      setIsError(true);
      return;
    }
    const source = sourceModel.normalize('NFKC').trim().replace(/\s+/g, ' ');
    const target = targetModel.normalize('NFKC').trim().replace(/\s+/g, ' ');
    if (source.length < 1 || target.length < 1 || source.toLocaleLowerCase('en') === target.toLocaleLowerCase('en')) {
      setMessage('Enter different existing and new model numbers.');
      setIsError(true);
      return;
    }
    const invalidRow = selectedRows.find(row => {
      const value = row.value.trim();
      return !value.toLocaleLowerCase('en').startsWith(source.toLocaleLowerCase('en')) ||
        (value.length > source.length && !/\s/.test(value[source.length]));
    });
    if (invalidRow) {
      setMessage(`Selected rows must start with the existing model number “${source}”.`);
      setIsError(true);
      return;
    }
    setBusyAction('copy-selected'); setMessage(''); setIsError(false);
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions/clone', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedRows.map(row => String(row.originalId || row.id)), sourceModel: source, targetModel: target })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not copy selected variants.');
      setManagedRows(await fetchManagedRows(selectedCategory));
      setSelectedRowKeys([]);
      setSourceModel('');
      setTargetModel('');
      setLoadedCategory(selectedCategory);
      setMessage(`${data.created} variant(s) copied to model ${target}.${data.skipped ? ` ${data.skipped} duplicate(s) skipped.` : ''}`);
    } catch (error: any) {
      setMessage(error?.message || 'Could not copy selected variants.');
      setIsError(true);
    } finally { setBusyAction(''); }
  };

  const saveManagedRows = async () => {
    if (loadedCategory !== selectedCategory) { setMessage('Load the selected list before saving.'); setIsError(true); return; }
    const changed = managedRows.filter(row => !row.original ||
      row.id !== row.original.id || row.supplyType !== row.original.supplyType || row.value !== row.original.value || row.unit !== row.original.unit ||
      Number(row.taxPercentage) !== row.original.taxPercentage || (row.parentHousingValue || '') !== (row.inferredParentHousing?.value || row.original.parentHousingValue || '') ||
      (row.parentHousingId || '') !== (row.inferredParentHousing?.id || row.original.parentHousingId || '') ||
      JSON.stringify(row.customFields || {}) !== JSON.stringify(row.original.customFields || {}));
    if (!changed.length) { setMessage('No changes to save.'); setIsError(false); return; }
    setBusyAction('save-rows'); setMessage(''); setIsError(false);
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions/rows', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: changed.map(row => ({
          originalId: row.originalId || '', id: row.id || '', supplyType: row.supplyType, value: row.value,
          taxPercentage: row.taxPercentage, unit: row.unit, parentHousingId: row.parentHousingId || '', parentHousingValue: row.parentHousingValue || '',
          customFields: row.customFields || {}, original: row.original
        })) })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save suggestions.');
      setManagedRows(await fetchManagedRows(selectedCategory));
      setSelectedRowKeys([]);
      setMessage('Database updated. ' + data.updated + ' updated, ' + data.created + ' added.');
    } catch (error: any) { setMessage(error?.message || 'Could not save suggestions.'); setIsError(true); }
    finally { setBusyAction(''); }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/crm/admin/order-item-suggestion-columns').then(response => response.json()).then(data => { if (active && Array.isArray(data.columns)) setCustomColumns(data.columns); }).catch(() => {});
    fetch('/api/crm/admin/order-item-suggestion-types').then(response => response.json()).then(data => { if (active && Array.isArray(data.supplyTypes) && data.supplyTypes.length) { setSupplyTypes(data.supplyTypes); setSelectedCategory(current => data.supplyTypes.includes(current) ? current : data.supplyTypes[0]); } }).catch(() => {});
    if (selectedCategory === 'Finish') fetch('/api/crm/admin/order-item-suggestions?supplyType=Housing').then(response => response.json()).then(data => { if (active && Array.isArray(data.suggestions)) setHousingRows(data.suggestions.map((row: any) => ({ id: String(row.id), value: String(row.value || '') }))); }).catch(() => {});
    return () => { active = false; };
  }, [selectedCategory]);

  const addCustomColumn = async () => {
    const label = window.prompt('Name the new column. It will be available for all supply types.');
    if (!label?.trim()) return;
    setBusyAction('save-columns');
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestion-columns', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ columns: customColumns.concat({ key: 'custom_' + Date.now(), label: label.trim(), position: customColumns.length }) }) });
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.columns)) throw new Error(data.error || 'Could not add column.');
      setCustomColumns(data.columns); setMessage('New column added for all supply types.'); setIsError(false);
    } catch (error: any) { setMessage(error?.message || 'Could not add column.'); setIsError(true); }
    finally { setBusyAction(''); }
  };

  const downloadCsv = async (supplyType: SuggestionType) => {
    setBusyAction(`download-${supplyType}`);
    setMessage('');
    setIsError(false);
    try {
      const response = await fetch(`/api/crm/admin/order-item-suggestions?supplyType=${encodeURIComponent(supplyType)}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.suggestions)) {
        throw new Error(data.error || `Could not download the ${supplyType} list.`);
      }
      const rows = [
        ['id', 'supply_type', 'suggestion_text', 'tax_percentage', 'unit'].join(','),
        ...data.suggestions.map((item: any) => [String(item.id), supplyType, String(item.value || ''), String(item.taxPercentage ?? getDefaultItemTaxPercentage(item.value)), String(item.unit || getDefaultOrderUnit(supplyType, item.value))].map(csvCell).join(','))
      ];
      const blob = new Blob(['\uFEFF', rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${FILE_SLUG_BY_CATEGORY[supplyType] || supplyType.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-order-suggestions.csv`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(`${supplyType} suggestions CSV downloaded.`);
    } catch (error: any) {
      setMessage(error?.message || `Could not download the ${supplyType} list.`);
      setIsError(true);
    } finally {
      setBusyAction('');
    }
  };

  const uploadCsv = async (supplyType: SuggestionType, file?: File) => {
    if (!file) return;
    setMessage('');
    setIsError(false);
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      setMessage('Choose a CSV file under 5 MB.');
      setIsError(true);
      return;
    }

    let items: ImportRow[];
    try {
      const parsed = parseCsv(await file.text());
      if (!parsed.length) throw new Error('The CSV file is empty.');
      const header = parsed[0].map(value => value.trim().toLowerCase());
      const hasUnitColumn = header.join('|') === 'id|supply_type|suggestion_text|tax_percentage|unit';
      const hasTaxColumn = header.join('|') === 'id|supply_type|suggestion_text|tax_percentage';
      const legacyHeader = header.join('|') === 'id|supply_type|suggestion_text';
      if (!hasUnitColumn && !hasTaxColumn && !legacyHeader) {
        throw new Error('Use CSV columns: id, supply_type, suggestion_text, tax_percentage, unit.');
      }
      if (parsed.length - 1 > 10000) throw new Error('The file can contain up to 10,000 suggestions.');

      const issues: string[] = [];
      const seenIds = new Set<string>();
      const seenValues = new Set<string>();
      items = [];
      parsed.slice(1).forEach((values, index) => {
        const rowNumber = index + 2;
        if (values.length !== (hasUnitColumn ? 5 : hasTaxColumn ? 4 : 3)) {
          issues.push(`Row ${rowNumber}: expected ${hasUnitColumn ? 'five' : hasTaxColumn ? 'four' : 'three'} CSV columns.`);
          return;
        }
        const [rawId, rawType, rawValue, rawTaxPercentage, rawUnit] = values;
        const id = rawId.trim();
        const normalizedRowType = tryNormalizeSupplyType(rawType);
        const value = rawValue.normalize('NFKC').trim().replace(/\s+/g, ' ');
        if (id && !/^\d+$/.test(id)) issues.push(`Row ${rowNumber}: ID must be a number or blank for a new suggestion.`);
        if (id && seenIds.has(id)) issues.push(`Row ${rowNumber}: ID ${id} appears more than once.`);
        if (normalizedRowType !== supplyType) {
          issues.push(`Row ${rowNumber}: supply_type must match ${supplyType}.`);
        }
        if (value.length < 2 || value.length > 255) issues.push(`Row ${rowNumber}: suggestion text must be 2–255 characters.`);
        const key = normalized(value);
        const taxPercentage = rawTaxPercentage === undefined ? 18 : parseItemTaxPercentage(rawTaxPercentage);
        if (rawTaxPercentage !== undefined && (taxPercentage === null || ![5, 18].includes(taxPercentage))) issues.push(`Row ${rowNumber}: tax_percentage must be 5 or 18.`);
        if (key && seenValues.has(key)) issues.push(`Row ${rowNumber}: duplicate suggestion text.`);
        if (id) seenIds.add(id);
        if (key) seenValues.add(key);
        if (id && !/^\d+$/.test(id)) return;
        if (normalizedRowType !== supplyType) return;
        if (value.length < 2 || value.length > 255 || !key || taxPercentage === null) return;
        items.push({ ...(id ? { id } : {}), supplyType, value, taxPercentage, ...(rawUnit ? { unit: normalizeOrderUnit(rawUnit, getDefaultOrderUnit(supplyType, value)) } : {}) });
      });
      if (issues.length) throw new Error(issues.slice(0, 12).join(' '));
    } catch (error: any) {
      setMessage(error?.message || 'Could not read this CSV file.');
      setIsError(true);
      return;
    }

    const emptyWarning = items.length === 0
      ? `The ${supplyType} suggestion list will be cleared because this file has no data rows. `
      : '';
    if (!window.confirm(`${emptyWarning}Replace the ${supplyType} suggestion list with the ${items.length} rows in this file? Existing rows absent from the file will be removed.`)) return;

    setBusyAction(`upload-${supplyType}`);
    setMessage('');
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyType, items })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || `Could not update the ${supplyType} list.`);
      setMessage(`${supplyType} suggestions updated: ${data.total} total, ${data.created} added, ${data.updated} edited, ${data.removed} removed.`);
    } catch (error: any) {
      setMessage(error?.message || `Could not update the ${supplyType} list.`);
      setIsError(true);
    } finally {
      setBusyAction('');
    }
  };

  const busy = Boolean(busyAction);
  const buttonClass = 'flex h-10 min-h-0 w-full items-center justify-center gap-2 rounded-lg border px-2 py-0 text-center text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60 cursor-pointer';

  return (
    <section id="order-item-suggestion-settings" data-theme-surface-level="3" className="flex h-full min-h-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">


      <h2 className="suggestion-grid-title shrink-0 md:hidden">Item Suggestion &amp; Tax Settings</h2>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-auto overscroll-contain touch-auto md:overflow-hidden">
        <div className="grid shrink-0 grid-cols-12 gap-2 xl:grid-cols-7 xl:pr-12">
          <select aria-label="Order suggestion division" value={selectedCategory} disabled={busy}
            onChange={event => { setSelectedCategory(event.target.value as SuggestionType); setManagedRows([]); setSelectedRowKeys([]); setSourceModel(''); setTargetModel(''); setLoadedCategory(null); setTypeFilter(''); setTaxFilter(''); setMessage(''); setIsError(false); }}
            className="col-span-4 xl:col-span-1 h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2 text-[10px] font-black uppercase tracking-wide text-slate-900 sm:text-xs cursor-pointer">
            {supplyTypes.map(category => <option key={category} value={category}>{category}</option>)}
            <option value={SHOW_ALL_ITEMS}>Show All Items</option>
          </select>
          <button type="button" onClick={() => void loadManagedRows()} disabled={busy} className={`${buttonClass} col-span-4 xl:col-span-1 border-slate-500 bg-slate-800 text-white hover:bg-slate-700`}><ListFilter className="h-4 w-4"/><span>Load</span></button>
          <button type="button" onClick={() => void saveManagedRows()} disabled={busy || !loadedCategory} className={`${buttonClass} col-span-4 xl:col-span-1 border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800`}><Save className="h-4 w-4"/><span>Save</span></button>
          <button type="button" onClick={async () => {
            const supplyType = window.prompt('New supply type name:')?.trim();
            if (!supplyType) return;
            setBusyAction('add-type'); setMessage(''); setIsError(false);
            try {
              const response = await fetch('/api/crm/admin/order-item-suggestion-types', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ supplyType }) });
              const data = await response.json();
              if (!response.ok || !Array.isArray(data.supplyTypes)) throw new Error(data.error || 'Could not add supply type.');
              setSupplyTypes(data.supplyTypes); setSelectedCategory(data.supplyTypes.find((type: string) => type.toLowerCase() === supplyType.toLowerCase()) || data.supplyTypes[data.supplyTypes.length - 1] || supplyType); setManagedRows([]); setLoadedCategory(null); setMessage('Supply type added.'); setIsError(false);
              await refreshOrderSupplyTypes();
            } catch (error: any) { setMessage(error?.message || 'Could not add supply type.'); setIsError(true); }
            finally { setBusyAction(''); }
          }} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} data-theme-button="primary" className={`${buttonClass} col-span-3 xl:col-span-1 border-blue-600 bg-blue-700 text-white hover:bg-blue-800`}><Plus className="h-4 w-4 shrink-0"/><span className="hidden xl:inline">Add supply type</span><span className="xl:hidden">Supply Type</span></button>
          <button type="button" onClick={async () => {
            if (!window.confirm(`Delete ${selectedCategory} and its saved suggestions?`)) return;
            setBusyAction('delete-type'); setMessage(''); setIsError(false);
            try {
              const response = await fetch('/api/crm/admin/order-item-suggestion-types', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ supplyType: selectedCategory }) });
              const data = await response.json();
              if (!response.ok || !Array.isArray(data.supplyTypes) || !data.supplyTypes.length) throw new Error(data.error || 'At least one supply type must remain.');
              setSupplyTypes(data.supplyTypes); setSelectedCategory(data.supplyTypes[0]); setManagedRows([]); setLoadedCategory(null); setMessage('Supply type and its suggestions deleted.'); setIsError(false);
              await refreshOrderSupplyTypes();
            } catch (error: any) { setMessage(error?.message || 'Could not delete supply type.'); setIsError(true); }
            finally { setBusyAction(''); }
          }} disabled={busy || supplyTypes.length <= 1 || selectedCategory === SHOW_ALL_ITEMS} className={`${buttonClass} col-span-3 xl:col-span-1 border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100`}><Trash2 className="h-4 w-4 shrink-0"/><span className="hidden xl:inline">Delete supply type</span><span className="xl:hidden">Supply Type</span></button>
          <button type="button" onClick={() => void downloadCsv(selectedCategory)} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} className={`${buttonClass} col-span-3 xl:col-span-1 border-blue-700 bg-blue-700 text-white hover:bg-blue-800`}><Download className="h-4 w-4 shrink-0"/><span className="hidden xl:inline">Download CSV</span><span className="xl:hidden">CSV</span></button>
          <button type="button" onClick={() => { setMessage(''); setIsError(false); fileInputRef.current?.click(); }} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} className={`${buttonClass} col-span-3 xl:col-span-1 border-slate-800 bg-slate-800 text-white hover:bg-slate-700`}><Upload className="h-4 w-4 shrink-0"/><span className="hidden xl:inline">Upload CSV</span><span className="xl:hidden">CSV</span></button>
        </div>
        <div className="suggestion-grid-tools grid shrink-0 grid-cols-6 items-center gap-2 xl:pr-12">
          <div className="order-1 col-span-6 flex min-w-0 gap-1 xl:order-none xl:col-span-3">
            <input aria-label="Find in database" placeholder="Find in database: ID or description" value={rowSearch} onChange={event => setRowSearch(event.target.value)} className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-[10px] text-slate-900 sm:text-xs" />
            <button type="button" data-theme-button="primary" className="flex h-10 shrink-0 items-center justify-center gap-1 rounded-lg border border-blue-700 bg-blue-700 px-2 text-[10px] font-bold text-white hover:bg-blue-800 sm:text-xs" disabled={busy}
              onClick={async () => { setBusyAction('find'); setMessage(''); setIsError(false); try { const rows = await fetchManagedRows(SHOW_ALL_ITEMS); setSelectedCategory(SHOW_ALL_ITEMS); setManagedRows(rows); setLoadedCategory(SHOW_ALL_ITEMS); setSelectedRowKeys([]); setTypeFilter(''); setTaxFilter(''); } catch (error: any) { setMessage(error?.message || 'Could not search suggestions.'); setIsError(true); } finally { setBusyAction(''); } }}><Search className="h-3.5 w-3.5"/><span className="whitespace-nowrap">Find in Database</span></button>
          </div>
          <button type="button" disabled={busy || !selectedRows.length} onClick={() => void deleteSelectedRows()} className="order-4 col-span-2 h-10 min-w-0 whitespace-nowrap rounded-lg border border-rose-400 bg-rose-50 px-1 text-[10px] font-bold text-rose-700 hover:bg-rose-100 xl:order-none xl:col-span-1 xl:text-xs">Delete Selected ({selectedRowKeys.length})</button>
          <button type="button" disabled={busy} onClick={() => void addManagedRow()} className="order-2 col-span-2 h-10 whitespace-nowrap rounded-lg border border-slate-500 bg-white px-2 text-[10px] font-bold text-slate-900 hover:bg-slate-50 xl:order-none xl:col-span-1 xl:text-xs">Add Row</button>
          <button type="button" disabled={busy} onClick={() => void addCustomColumn()} className="order-3 col-span-2 h-9 whitespace-nowrap rounded-lg border border-slate-500 bg-white px-2 text-[10px] font-bold text-slate-900 hover:bg-slate-50 xl:order-none xl:col-span-2 xl:text-xs">Add Column</button>
          <label className="order-5 col-span-2 flex h-10 min-w-0 items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-slate-700 xl:order-none xl:col-span-2 xl:text-xs">Existing model
            <input aria-label="Existing model prefix" value={sourceModel} onChange={event => setSourceModel(event.target.value)} disabled={busy || !selectedRows.length} className="h-8 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-[10px] sm:text-xs" />
          </label>
          <label className="order-6 col-span-2 flex h-9 min-w-0 items-center gap-1 whitespace-nowrap text-[10px] font-semibold text-slate-700 xl:order-none xl:col-span-2 xl:text-xs">New model
            <input aria-label="New model number" value={targetModel} onChange={event => setTargetModel(event.target.value)} disabled={busy || !selectedRows.length} className="h-8 min-w-0 flex-1 rounded border border-slate-300 bg-white px-1 text-[10px] sm:text-xs" />
          </label>
          <button type="button" disabled={busy || !selectedRows.length} onClick={() => void cloneSelectedRows()} className="order-7 col-span-2 flex h-9 min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg border border-blue-300 bg-white px-1 text-[10px] font-bold text-blue-800 hover:bg-blue-50 xl:order-none xl:col-span-1 xl:text-xs"><Copy className="h-3.5 w-3.5 shrink-0"/>Copy Variants</button>
        </div>
        <input ref={fileInputRef} type="file" accept=".csv,text/csv" className="hidden" aria-label={`Choose updated ${selectedCategory} suggestions CSV`} onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadCsv(selectedCategory, file); }} />

        {message && <p role={isError ? 'alert' : 'status'} className={`shrink-0 text-[11px] font-semibold ${isError ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
        <datalist id="order-item-parent-housing-options">{housingRows.map(housing => <option key={housing.id} value={housing.value} />)}</datalist>
        <h2 className="suggestion-grid-title hidden shrink-0 md:flex">Item Suggestion &amp; Tax Settings</h2>
        <div className="suggestion-grid md:min-h-0 md:flex-1 md:overflow-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 bg-white text-left text-[10px] text-black">
            <thead className="sticky top-0 z-20 bg-slate-900 text-sm font-bold text-white"><tr>
              <th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap"><input type="checkbox" aria-label="Select all loaded suggestion rows" checked={allRowsSelected} onChange={event => { if (event.target.checked) { setSelectedRowKeys(managedRows.map(rowKey)); const first = managedRows[0]?.value.trim().split(/\s+/)[0] || ''; setSourceModel(first); } else { setSelectedRowKeys([]); setSourceModel(''); } }} /></th>
              <th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">S.No.</th><th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">ID</th><th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">{selectedCategory === SHOW_ALL_ITEMS ? <select aria-label="Filter by supply type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)} className="max-w-28 bg-slate-900 text-white"><option value="">All supply types</option>{supplyTypes.map(type => <option key={type} value={type}>{type}</option>)}</select> : "Supply Type"}</th>
              <th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">Item Description</th><th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">{selectedCategory === SHOW_ALL_ITEMS ? <select aria-label="Filter by tax percentage" value={taxFilter} onChange={event => setTaxFilter(event.target.value)} className="bg-slate-900 text-white"><option value="">Tax %: All</option><option value="5">5%</option><option value="18">18%</option></select> : "Tax %"}</th><th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">Unit</th>
              <th className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">Parent Housing</th>{customColumns.map(column => <th key={column.key} className="border border-slate-950 bg-slate-900 px-1 py-1 font-bold text-white whitespace-nowrap">{column.label}</th>)}
            </tr></thead>
            <tbody>{displayedRows.map(({ row, index }, visibleIndex) => {
              const key = rowKey(row);
              const rowEditable = Boolean(loadedCategory);
              return (
                <tr key={key}>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><input type="checkbox" aria-label={`Select suggestion row ${index + 1}`} checked={selectedRowKeys.includes(key)} onChange={event => {
                    setSelectedRowKeys(previous => event.target.checked ? [...previous, key] : previous.filter(value => value !== key));
                    if (event.target.checked && !selectedRowKeys.length) setSourceModel(row.value.trim().split(/\s+/)[0] || '');
                  }} /></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 font-mono text-black">{visibleIndex + 1}</td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><input aria-label="Suggestion ID" value={row.id || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, id: event.target.value } : item))} className="h-4 w-16 rounded-none border-0 bg-white px-1 py-0 text-[10px] text-black disabled:bg-white" /></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><ViewportSelect ariaLabel={`Suggestion supply type for ${row.value || 'new item'}`} value={row.supplyType} options={supplyTypes} disabled={!rowEditable || busy} onChange={value => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, supplyType: value } : item))} /></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><input ref={row.draftId !== undefined && row.draftId === focusedDraftId ? draftDescriptionRef : undefined} aria-label={`Description for ${row.supplyType} row ${visibleIndex + 1}`} value={row.value} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} className="h-4 w-full rounded-none border-0 bg-white px-1 py-0 text-black text-[10px] disabled:bg-white" /></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><select aria-label={`Tax percentage for ${row.value || 'new item'}`} value={[5,18].includes(Number(row.taxPercentage)) ? Number(row.taxPercentage) : 18} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, taxPercentage: Number(event.target.value) as ItemTaxPercentage } : item))} className="h-4 rounded-none border-0 bg-white px-1 py-0 text-black text-[10px] disabled:bg-white"><option value={5}>5%</option><option value={18}>18%</option></select></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black"><ViewportSelect ariaLabel={`Unit for ${row.value || 'new item'}`} value={normalizeOrderUnit(row.unit, getDefaultOrderUnit(row.supplyType, row.value))} options={DEFAULT_UNITS} disabled={!rowEditable || busy} onChange={value => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, unit: value } : item))} /></td>
                  <td className="border border-slate-950 bg-white px-1 py-0 text-black">{row.supplyType === 'Finish' ? <input aria-label={`Parent housing for ${row.value || 'item'}`} list="order-item-parent-housing-options" value={row.parentHousingValue || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, parentHousingValue: event.target.value, parentHousingId: undefined } : item))} className="h-4 w-40 rounded-none border-0 bg-white px-1 py-0 text-black text-[10px] text-black disabled:bg-white" /> : '—'}</td>
                  {customColumns.map(column => <td key={column.key} className="border border-slate-950 bg-white px-1 py-0 text-black"><input aria-label={column.label + ' for ' + (row.value || 'new item')} value={row.customFields?.[column.key] || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, customFields: { ...(item.customFields || {}), [column.key]: event.target.value } } : item))} className="h-4 w-full rounded-none border-0 bg-white px-1 py-0 text-[10px] text-black disabled:bg-white" /></td>)}
                </tr>
              );
            })}</tbody>
          </table>
        </div>

      </div>
    </section>
  );
};
