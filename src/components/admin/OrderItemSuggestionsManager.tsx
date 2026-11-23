import React, { useRef, useState } from 'react';
import { Download, RefreshCw, Trash2, Upload } from 'lucide-react';
import { ORDER_SUPPLY_TYPES, OrderSupplyType, tryNormalizeSupplyType } from '../../utils/universalOrderItemUtils';
import { getDefaultItemTaxPercentage, parseItemTaxPercentage } from '../../utils/orderItemTax';

type SuggestionType = OrderSupplyType;
type ImportRow = { id?: string; supplyType: SuggestionType; value: string; taxPercentage: 5 | 18 };

const FILE_SLUG_BY_CATEGORY: Record<SuggestionType, string> = {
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

export const OrderItemSuggestionsManager: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<SuggestionType>('Housing');
  const [busyAction, setBusyAction] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
        ...data.suggestions.map((item: any) => [String(item.id), supplyType, String(item.value || ''), String(item.taxPercentage || getDefaultItemTaxPercentage(item.value))].map(csvCell).join(','))
      ];
      const blob = new Blob(['\uFEFF', rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${FILE_SLUG_BY_CATEGORY[supplyType]}-order-suggestions.csv`;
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

  const clearSelectedDivision = async () => {
    const supplyType = selectedCategory;
    if (!window.confirm(`Remove every ${supplyType} suggestion? Other divisions will remain unchanged.`)) return;
    setBusyAction(`clear-${supplyType}`);
    setMessage('');
    setIsError(false);
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyType, items: [] })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || `Could not clear the ${supplyType} list.`);
      setMessage(`${supplyType} suggestions cleared. ${data.removed || 0} rows removed.`);
    } catch (error: any) {
      setMessage(error?.message || `Could not clear the ${supplyType} list.`);
      setIsError(true);
    } finally {
      setBusyAction('');
    }
  };

  const clearAllDivisions = async () => {
    if (!window.confirm('Permanently remove all suggestions from all 7 divisions and restart suggestion numbering at 1?')) return;
    setBusyAction('clear-all');
    setMessage('');
    setIsError(false);
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions', { method: 'DELETE' });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not clear all suggestion lists.');
      setMessage(`All 7 divisions cleared. ${data.removed || 0} rows removed; new suggestions will start at ID 1.`);
    } catch (error: any) {
      setMessage(error?.message || 'Could not clear all suggestion lists.');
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
        const taxPercentage = rawTaxPercentage === undefined ? getDefaultItemTaxPercentage(value) : parseItemTaxPercentage(rawTaxPercentage);
        if (rawTaxPercentage !== undefined && !taxPercentage) issues.push(`Row ${rowNumber}: tax_percentage must be 5 or 18.`);
        if (key && seenValues.has(key)) issues.push(`Row ${rowNumber}: duplicate suggestion text.`);
        if (id) seenIds.add(id);
        if (key) seenValues.add(key);
        if (id && !/^\d+$/.test(id)) return;
        if (normalizedRowType !== supplyType) return;
        if (value.length < 2 || value.length > 255 || !key || !taxPercentage) return;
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
    <section id="order-item-suggestion-settings" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
      <div>
        <h2 className="text-base font-black text-slate-900">Order Description Suggestions (7 Divisions)</h2>
        <p className="mt-1 text-[11px] text-slate-600">CSV includes the editable tax_percentage column (5 or 18). New item suggestions must have an explicit tax percentage; legacy three-column imports use the standard item mapping.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(210px,1.8fr)_repeat(4,minmax(0,1fr))]">
        <select
          aria-label="Order suggestion division"
          value={selectedCategory}
          disabled={busy}
          onChange={(event) => {
            setSelectedCategory(event.target.value as SuggestionType);
            setMessage('');
            setIsError(false);
          }}
          className="col-span-2 h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-black uppercase tracking-wide text-slate-900 cursor-pointer lg:col-span-1"
        >
          {ORDER_SUPPLY_TYPES.map(category => (
            <option key={category} value={category}>{category}</option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => void downloadCsv(selectedCategory)}
          disabled={busy}
          data-theme-button="primary"
          className={`${buttonClass} border-blue-200 bg-blue-700 text-white hover:bg-blue-800`}
        >
          {busyAction === `download-${selectedCategory}` ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
          <span>Download {selectedCategory} CSV</span>
        </button>

        <button
          type="button"
          onClick={() => { setMessage(''); setIsError(false); fileInputRef.current?.click(); }}
          disabled={busy}
          data-theme-button="warning"
          className={`${buttonClass} border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-500`}
        >
          {busyAction === `upload-${selectedCategory}` ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 shrink-0" />}
          <span>Update {selectedCategory} CSV</span>
        </button>

        <button
          type="button"
          onClick={() => void clearSelectedDivision()}
          disabled={busy}
          data-theme-button="danger"
          className={`${buttonClass} border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100`}
        >
          {busyAction === `clear-${selectedCategory}` ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4 shrink-0" />}
          <span>Clear {selectedCategory}</span>
        </button>

        <button
          type="button"
          onClick={() => void clearAllDivisions()}
          disabled={busy}
          data-theme-button="danger"
          className={`${buttonClass} border-red-300 bg-red-50 text-red-700 hover:bg-red-100`}
        >
          {busyAction === 'clear-all' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          <span>Clear All 7 Divisions</span>
        </button>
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



      {message && <p role={isError ? 'alert' : 'status'} className={`text-[11px] font-semibold ${isError ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  );
};
