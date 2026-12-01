import React, { useEffect, useRef, useState } from 'react';
import { Download, RefreshCw, Upload, Save, ListFilter, Plus, Trash2, Copy } from 'lucide-react';
import { ORDER_SUPPLY_TYPES, tryNormalizeSupplyType } from '../../utils/universalOrderItemUtils';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage, type ItemTaxPercentage } from '../../utils/orderItemTax';
import { refreshOrderSupplyTypes } from '../../utils/useOrderSupplyTypes';

type SuggestionType = string;
type ImportRow = { id?: string; supplyType: SuggestionType; value: string; taxPercentage: ItemTaxPercentage };
type ManagedRow = { id?: string; originalId?: string; supplyType: SuggestionType; value: string; taxPercentage: ItemTaxPercentage; parentHousingId?: string; parentHousingValue?: string; customFields: Record<string, string>; original?: { id: string; supplyType: string; value: string; taxPercentage: number; parentHousingId?: string; parentHousingValue?: string; customFields: Record<string, string> } };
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

export const OrderItemSuggestionsManager: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<SuggestionType>('Housing');
  const [supplyTypes, setSupplyTypes] = useState<string[]>([...ORDER_SUPPLY_TYPES]);
  const [busyAction, setBusyAction] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [managedRows, setManagedRows] = useState<ManagedRow[]>([]);
  const [customColumns, setCustomColumns] = useState<CustomColumn[]>([]);
  const [housingRows, setHousingRows] = useState<Array<{id: string; value: string}>>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [loadedCategory, setLoadedCategory] = useState<SuggestionType | null>(null);
  const [selectedRowKeys, setSelectedRowKeys] = useState<string[]>([]);
  const [sourceModel, setSourceModel] = useState('');
  const [targetModel, setTargetModel] = useState('');
  const [rowSearch, setRowSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [taxFilter, setTaxFilter] = useState('');

  const rowKey = (row: ManagedRow, index: number) => row.originalId || row.id
    ? `saved:${row.originalId || row.id}`
    : `new:${index}`;
  const selectedRows = managedRows.filter((row, index) => selectedRowKeys.includes(rowKey(row, index)));
  const allRowsSelected = managedRows.length > 0 && managedRows.every((row, index) => selectedRowKeys.includes(rowKey(row, index)));
  const displayedRows = managedRows.map((row, index) => ({ row, index })).filter(({ row }) =>
    (!typeFilter || row.supplyType === typeFilter) &&
    (!taxFilter || String(row.taxPercentage) === taxFilter) &&
    (!rowSearch.trim() || [row.id, row.supplyType, row.value, row.parentHousingId].join(' ').toLocaleLowerCase('en').includes(rowSearch.trim().toLocaleLowerCase('en')))
  );

  const fetchManagedRows = async (category: SuggestionType): Promise<ManagedRow[]> => {
    const categories = category === SHOW_ALL_ITEMS ? supplyTypes : [category];
    const results = await Promise.all(categories.map(async supplyType => {
      const response = await fetch(`/api/crm/admin/order-item-suggestions?supplyType=${encodeURIComponent(supplyType)}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.suggestions)) throw new Error(data.error || `Could not load ${supplyType} suggestions.`);
      return data.suggestions.map((item: any) => {
        const row: ManagedRow = { id: String(item.id), originalId: String(item.id), supplyType: String(item.supplyType || supplyType), value: String(item.value || ''), taxPercentage: parseItemTaxPercentage(item.taxPercentage) ?? getDefaultItemTaxPercentage(item.value), parentHousingId: item.parentHousingId, parentHousingValue: String(item.parentHousingValue || item.customFields?.__parentHousingText || ''), customFields: Object.fromEntries(Object.entries(item.customFields || {}).filter(([key]) => key !== '__parentHousingText').map(([key, value]) => [key, String(value ?? '')])) };
        row.original = { id: row.id!, supplyType: row.supplyType, value: row.value, taxPercentage: Number(item.taxPercentage ?? row.taxPercentage), parentHousingId: row.parentHousingId, parentHousingValue: row.parentHousingValue || '', customFields: { ...row.customFields } };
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
        if (matches.length === 1) { row.parentHousingId = matches[0].id; row.parentHousingValue = matches[0].value; }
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

  const deleteSelectedRows = async () => {
    if (!selectedRows.length) return;
    if (selectedRows.length > 500) { setMessage('Select no more than 500 rows at a time.'); setIsError(true); return; }
    if (!window.confirm(`Delete ${selectedRows.length} selected suggestion row(s)? This cannot be undone.`)) return;
    setBusyAction('delete-selected'); setMessage(''); setIsError(false);
    const selectedKeys = new Set(selectedRowKeys);
    const ids = selectedRows.map(row => String(row.originalId || row.id || '')).filter(Boolean);
    try {
      if (ids.length) {
        const response = await fetch('/api/crm/admin/order-item-suggestions/selected', {
          method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids })
        });
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.error || 'Could not delete selected suggestions.');
      }
      setManagedRows(rows => rows.filter((row, index) => !selectedKeys.has(rowKey(row, index))));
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
    if (selectedRows.some(row => !row.id)) {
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
      row.id !== row.original.id || row.supplyType !== row.original.supplyType || row.value !== row.original.value ||
      Number(row.taxPercentage) !== row.original.taxPercentage || (row.parentHousingValue || '') !== (row.original.parentHousingValue || '') ||
      JSON.stringify(row.customFields || {}) !== JSON.stringify(row.original.customFields || {}));
    if (!changed.length) { setMessage('No changes to save.'); setIsError(false); return; }
    setBusyAction('save-rows'); setMessage(''); setIsError(false);
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions/rows', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: changed.map(row => ({
          originalId: row.originalId || '', id: row.id || '', supplyType: row.supplyType, value: row.value,
          taxPercentage: row.taxPercentage, parentHousingId: row.parentHousingId || '', parentHousingValue: row.parentHousingValue || '',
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
        ['id', 'supply_type', 'suggestion_text', 'tax_percentage'].join(','),
        ...data.suggestions.map((item: any) => [String(item.id), supplyType, String(item.value || ''), String(item.taxPercentage ?? getDefaultItemTaxPercentage(item.value))].map(csvCell).join(','))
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
      const hasTaxColumn = header.join('|') === 'id|supply_type|suggestion_text|tax_percentage';
      const legacyHeader = header.join('|') === 'id|supply_type|suggestion_text';
      if (!hasTaxColumn && !legacyHeader) {
        throw new Error('Use CSV columns: id, supply_type, suggestion_text, tax_percentage.');
      }
      if (parsed.length - 1 > 10000) throw new Error('The file can contain up to 10,000 suggestions.');

      const issues: string[] = [];
      const seenIds = new Set<string>();
      const seenValues = new Set<string>();
      items = [];
      parsed.slice(1).forEach((values, index) => {
        const rowNumber = index + 2;
        if (values.length !== (hasTaxColumn ? 4 : 3)) {
          issues.push(`Row ${rowNumber}: expected ${hasTaxColumn ? 'four' : 'three'} CSV columns.`);
          return;
        }
        const [rawId, rawType, rawValue, rawTaxPercentage] = values;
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
        items.push({ ...(id ? { id } : {}), supplyType, value, taxPercentage });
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
  const buttonClass = 'flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-center text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60 cursor-pointer';

  return (
    <section id="order-item-suggestion-settings" className="flex h-full min-h-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 sm:p-4 shadow-sm">
      <div>
        <h2 className="text-base font-black text-slate-900">Item Suggestion &amp; Tax Settings</h2>
      </div>

      <div className="grid grid-cols-4 gap-2 lg:grid-cols-[minmax(220px,1.6fr)_repeat(4,minmax(125px,1fr))]">
        <select aria-label="Order suggestion division" value={selectedCategory} disabled={busy}
          onChange={event => { setSelectedCategory(event.target.value as SuggestionType); setManagedRows([]); setSelectedRowKeys([]); setSourceModel(''); setTargetModel(''); setLoadedCategory(null); setMessage(''); setIsError(false); }}
          className="col-span-2 lg:col-span-1 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black uppercase tracking-wide text-slate-900 cursor-pointer">
          {supplyTypes.map(category => <option key={category} value={category}>{category}</option>)}
          <option value={SHOW_ALL_ITEMS}>Show All Items</option>
        </select>
        <button type="button" onClick={() => void loadManagedRows()} disabled={busy} className={`${buttonClass} border-slate-300 bg-slate-100 text-slate-900 hover:bg-slate-200`}><ListFilter className="h-4 w-4"/><span>Load</span></button>
        <button type="button" onClick={() => void saveManagedRows()} disabled={busy || !loadedCategory} className={`${buttonClass} border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800`}><Save className="h-4 w-4"/><span>Save</span></button>
        <button type="button" onClick={() => setManagedRows(rows => [...rows, { supplyType: selectedCategory === SHOW_ALL_ITEMS ? (supplyTypes[0] || 'Housing') : selectedCategory, value: '', taxPercentage: 18, customFields: {} }])} disabled={busy || !loadedCategory} className={`${buttonClass} border-slate-500 bg-white text-slate-900 hover:bg-slate-100`}><Plus className="h-4 w-4"/><span>Add Row</span></button>
        <button type="button" onClick={() => void downloadCsv(selectedCategory)} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} className={`${buttonClass} col-span-2 lg:col-span-1 border-blue-200 bg-blue-700 text-white hover:bg-blue-800`}><Download className="h-4 w-4"/><span>Download CSV</span></button>
        <button type="button" onClick={() => { setMessage(''); setIsError(false); fileInputRef.current?.click(); }} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} className={`${buttonClass} col-span-2 lg:col-span-1 border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-500`}><Upload className="h-4 w-4"/><span>Upload CSV</span></button>
      </div>
      <div className="flex flex-wrap gap-2">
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
        }} disabled={busy || selectedCategory === SHOW_ALL_ITEMS} data-theme-button="primary" className="h-9 rounded-lg border border-blue-600 bg-blue-700 px-3 text-xs font-bold text-white hover:bg-blue-800"><Plus className="mr-1 inline h-3.5 w-3.5"/>Add supply type</button>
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
        }} disabled={busy || supplyTypes.length <= 1 || selectedCategory === SHOW_ALL_ITEMS} className="h-9 rounded-lg border border-rose-300 px-3 text-xs font-bold text-rose-700"><Trash2 className="mr-1 inline h-3.5 w-3.5"/>Delete supply type</button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,text/csv"
        className="hidden"
        aria-label={`Choose updated ${selectedCategory} suggestions CSV`}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          void uploadCsv(selectedCategory, file);
        }}
      />



      <div className="flex flex-wrap items-center gap-2 rounded-t-xl border border-b-0 border-slate-300 bg-slate-50 p-2">
        <input aria-label="Find in database" placeholder="Find in database: ID or description" value={rowSearch} onChange={event => setRowSearch(event.target.value)} className="min-w-[220px] flex-1 rounded-lg border bg-white px-3 py-2 text-xs" />
        <button type="button" data-theme-button="primary" className="rounded-lg border border-blue-600 bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800" disabled={busy}
          onClick={async () => { setBusyAction('find'); setMessage(''); setIsError(false); try { const rows = await fetchManagedRows(SHOW_ALL_ITEMS); setSelectedCategory(SHOW_ALL_ITEMS); setManagedRows(rows); setLoadedCategory(SHOW_ALL_ITEMS); setSelectedRowKeys([]); } catch (error: any) { setMessage(error?.message || 'Could not search suggestions.'); setIsError(true); } finally { setBusyAction(''); } }}>Find in Database</button>
        {selectedCategory === SHOW_ALL_ITEMS && <>
          <select aria-label="Filter by supply type" value={typeFilter} onChange={event => setTypeFilter(event.target.value)} className="rounded-lg border bg-white px-2 py-2 text-xs"><option value="">All supply types</option>{supplyTypes.map(type => <option key={type} value={type}>{type}</option>)}</select>
          <select aria-label="Filter by tax percentage" value={taxFilter} onChange={event => setTaxFilter(event.target.value)} className="rounded-lg border bg-white px-2 py-2 text-xs"><option value="">All tax rates</option><option value="5">5%</option><option value="18">18%</option></select>
        </>}
      </div>
      <datalist id="order-item-parent-housing-options">{housingRows.map(housing => <option key={housing.id} value={housing.value} />)}</datalist>
      <div className="min-h-0 flex-1 overflow-auto rounded-b-xl border border-slate-300">
        <table className="w-full min-w-[760px] border-collapse bg-white text-left text-[10px] text-slate-950">
          <thead className="sticky top-0 z-20 bg-white text-slate-950"><tr>
            <th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap"><input type="checkbox" aria-label="Select all loaded suggestion rows" checked={allRowsSelected} onChange={event => { if (event.target.checked) { setSelectedRowKeys(managedRows.map(rowKey)); const first = managedRows[0]?.value.trim().split(/\s+/)[0] || ''; setSourceModel(first); } else { setSelectedRowKeys([]); setSourceModel(''); } }} /></th>
            <th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">S.No.</th><th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">ID</th><th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">Supply Type</th>
            <th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">Item Description</th><th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">Tax %</th>
            <th className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">Parent Housing</th>{customColumns.map(column => <th key={column.key} className="border border-black bg-white px-1 py-0.5 whitespace-nowrap">{column.label}</th>)}
          </tr></thead>
          <tbody>{displayedRows.map(({ row, index }, visibleIndex) => {
            const key = rowKey(row, index);
            const rowEditable = Boolean(loadedCategory);
            return (
              <tr key={key}>
                <td className="border border-black bg-white px-1 py-0"><input type="checkbox" aria-label={`Select suggestion row ${index + 1}`} checked={selectedRowKeys.includes(key)} onChange={event => {
                  setSelectedRowKeys(previous => event.target.checked ? [...previous, key] : previous.filter(value => value !== key));
                  if (event.target.checked && !selectedRowKeys.length) setSourceModel(row.value.trim().split(/\s+/)[0] || '');
                }} /></td>
                <td className="border border-black bg-white px-1 py-0 font-mono">{visibleIndex + 1}</td>
                <td className="border border-black bg-white px-1 py-0"><input aria-label="Suggestion ID" value={row.id || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, id: event.target.value } : item))} className="h-5 w-16 rounded-none border-0 bg-white px-1 py-0 text-[10px] text-slate-950 disabled:bg-white" /></td>
                <td className="border border-black bg-white px-1 py-0"><select aria-label="Suggestion supply type" value={row.supplyType} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, supplyType: event.target.value } : item))} className="h-5 w-28 rounded-none border border-black bg-white px-1 py-0 text-[10px] text-slate-950 disabled:bg-white">{supplyTypes.map(type => <option key={type} value={type}>{type}</option>)}</select></td>
                <td className="border border-black bg-white px-1 py-0"><input aria-label={`Description for ${row.supplyType} row ${visibleIndex + 1}`} value={row.value} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, value: event.target.value } : item))} className="h-5 w-full rounded-none border border-black bg-white px-1 py-0 text-[10px] text-slate-950 disabled:bg-white" /></td>
                <td className="border border-black bg-white px-1 py-0"><select aria-label={`Tax percentage for ${row.value || 'new item'}`} value={[5,18].includes(Number(row.taxPercentage)) ? Number(row.taxPercentage) : 18} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, taxPercentage: Number(event.target.value) as ItemTaxPercentage } : item))} className="h-5 rounded-none border border-black bg-white px-1 py-0 text-[10px] text-slate-950 disabled:bg-white"><option value={5}>5%</option><option value={18}>18%</option></select></td>
                <td className="border border-black bg-white px-1 py-0">{row.supplyType === 'Finish' ? <input aria-label={`Parent housing for ${row.value || 'item'}`} list="order-item-parent-housing-options" value={row.parentHousingValue || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, parentHousingValue: event.target.value, parentHousingId: undefined } : item))} className="h-5 w-40 rounded-none border border-black bg-white px-1 py-0 text-[10px] text-slate-950 disabled:bg-white" /> : '—'}</td>
                {customColumns.map(column => <td key={column.key} className="border border-black bg-white px-1 py-0"><input aria-label={column.label + ' for ' + (row.value || 'new item')} value={row.customFields?.[column.key] || ''} disabled={!rowEditable || busy} onChange={event => setManagedRows(rows => rows.map((item, i) => i === index ? { ...item, customFields: { ...(item.customFields || {}), [column.key]: event.target.value } } : item))} className="w-full rounded border px-1 py-1 disabled:bg-slate-100" /></td>)}
              </tr>
            );
          })}</tbody>
        </table>
        <div className="flex flex-wrap items-center gap-2 border-t bg-slate-50 p-2">
          <span className="mr-auto text-xs font-semibold text-slate-600">{selectedRowKeys.length} selected · {displayedRows.length} shown / {managedRows.length} loaded</span>
          <button type="button" disabled={busy || !selectedRows.length} onClick={() => void deleteSelectedRows()} className="rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">Delete Selected</button>
          <label className="flex items-center gap-1 text-[11px] font-semibold">Existing model
            <input aria-label="Existing model prefix" value={sourceModel} onChange={event => setSourceModel(event.target.value)} disabled={busy || !selectedRows.length} className="w-28 rounded-md border px-2 py-1" />
          </label>
          <label className="flex items-center gap-1 text-[11px] font-semibold">New model
            <input aria-label="New model number" value={targetModel} onChange={event => setTargetModel(event.target.value)} disabled={busy || !selectedRows.length} className="w-28 rounded-md border px-2 py-1" />
          </label>
          <button type="button" disabled={busy || !selectedRows.length} onClick={() => void cloneSelectedRows()} className="rounded-lg border border-blue-300 px-3 py-2 text-xs font-bold text-blue-800"><Copy className="mr-1 inline h-3.5 w-3.5"/>Copy Variants</button>
          <button type="button" disabled={busy || selectedCategory === SHOW_ALL_ITEMS} onClick={() => setManagedRows(rows => [...rows, { supplyType: selectedCategory, value: '', taxPercentage: 18, customFields: {} }])} className="rounded-lg border px-3 py-2 text-xs font-bold">Add row</button>
          <button type="button" disabled={busy} onClick={() => void addCustomColumn()} className="rounded-lg border px-3 py-2 text-xs font-bold">Add new column</button>
        </div>
      </div>

      {message && <p role={isError ? 'alert' : 'status'} className={`text-[11px] font-semibold ${isError ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  );
};
