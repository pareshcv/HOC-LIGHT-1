import React, { useRef, useState } from 'react';
import { Download, RefreshCw, Upload } from 'lucide-react';

type SuggestionType = 'Finish' | 'Housing';
type ImportRow = { id?: string; supplyType: SuggestionType; value: string };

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
  const [busyAction, setBusyAction] = useState('');
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const finishFileRef = useRef<HTMLInputElement>(null);
  const housingFileRef = useRef<HTMLInputElement>(null);

  const downloadCsv = async (supplyType: SuggestionType) => {
    setBusyAction(`download-${supplyType}`);
    setMessage('');
    setIsError(false);
    try {
      const response = await fetch(`/api/crm/admin/order-item-suggestions?supplyType=${supplyType}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.suggestions)) {
        throw new Error(data.error || `Could not download the ${supplyType} list.`);
      }
      const rows = [
        ['id', 'supply_type', 'suggestion_text'].join(','),
        ...data.suggestions.map((item: any) => [String(item.id), supplyType, String(item.value || '')].map(csvCell).join(','))
      ];
      const blob = new Blob(['\uFEFF', rows.join('\r\n')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${supplyType.toLowerCase()}-order-suggestions.csv`;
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
      if (header.join('|') !== 'id|supply_type|suggestion_text') {
        throw new Error('Use the downloaded CSV format: id, supply_type, suggestion_text.');
      }
      if (parsed.length - 1 > 10000) throw new Error('The file can contain up to 10,000 suggestions.');

      const issues: string[] = [];
      const seenIds = new Set<string>();
      const seenValues = new Set<string>();
      items = [];
      parsed.slice(1).forEach((values, index) => {
        const rowNumber = index + 2;
        if (values.length !== 3) {
          issues.push(`Row ${rowNumber}: expected exactly three CSV columns.`);
          return;
        }
        const [rawId, rawType, rawValue] = values;
        const id = rawId.trim();
        const type = rawType.trim().toLowerCase();
        const value = rawValue.normalize('NFKC').trim().replace(/\s+/g, ' ');
        if (id && !/^\d+$/.test(id)) issues.push(`Row ${rowNumber}: ID must be a number or blank for a new suggestion.`);
        if (id && seenIds.has(id)) issues.push(`Row ${rowNumber}: ID ${id} appears more than once.`);
        if (!['finish', 'housing'].includes(type) || type !== supplyType.toLowerCase()) {
          issues.push(`Row ${rowNumber}: supply_type must be ${supplyType}.`);
        }
        if (value.length < 2 || value.length > 255) issues.push(`Row ${rowNumber}: suggestion text must be 2–255 characters.`);
        const key = normalized(value);
        if (key && seenValues.has(key)) issues.push(`Row ${rowNumber}: duplicate suggestion text.`);
        if (id) seenIds.add(id);
        if (key) seenValues.add(key);
        if (id && !/^\d+$/.test(id)) return;
        if (!['finish', 'housing'].includes(type) || type !== supplyType.toLowerCase()) return;
        if (value.length < 2 || value.length > 255 || !key || seenValues.has(`__invalid__`)) return;
        items.push({ ...(id ? { id } : {}), supplyType, value });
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
  const buttonClass = 'flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border px-3 py-3 text-center text-xs font-bold transition-colors disabled:cursor-wait disabled:opacity-60 sm:min-h-11';

  return (
    <section id="order-item-suggestion-settings" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
      <div>
        <h2 className="text-base font-black text-slate-900">Order Description Suggestions</h2>
        <p className="mt-1 text-[11px] text-slate-600">Download a category CSV, edit it in Excel, then upload it to replace that category's list.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <button type="button" onClick={() => void downloadCsv('Finish')} disabled={busy} className={`${buttonClass} border-blue-200 bg-blue-700 text-white hover:bg-blue-800`}>
          {busyAction === 'download-Finish' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
          <span>Download Finish Suggestions</span>
        </button>
        <button type="button" onClick={() => void downloadCsv('Housing')} disabled={busy} className={`${buttonClass} border-blue-200 bg-blue-700 text-white hover:bg-blue-800`}>
          {busyAction === 'download-Housing' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
          <span>Download Housing Suggestions</span>
        </button>
        <button type="button" onClick={() => { setMessage(''); setIsError(false); finishFileRef.current?.click(); }} disabled={busy} className={`${buttonClass} border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-500`}>
          {busyAction === 'upload-Finish' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 shrink-0" />}
          <span>Update Finish Suggestions</span>
        </button>
        <button type="button" onClick={() => { setMessage(''); setIsError(false); housingFileRef.current?.click(); }} disabled={busy} className={`${buttonClass} border-amber-300 bg-amber-400 text-slate-950 hover:bg-amber-500`}>
          {busyAction === 'upload-Housing' ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4 shrink-0" />}
          <span>Update Housing Suggestions</span>
        </button>
      </div>

      <input ref={finishFileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Choose updated Finish suggestions CSV" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadCsv('Finish', file); }} />
      <input ref={housingFileRef} type="file" accept=".csv,text/csv" className="hidden" aria-label="Choose updated Housing suggestions CSV" onChange={event => { const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''; void uploadCsv('Housing', file); }} />

      {message && <p role={isError ? 'alert' : 'status'} className={`text-[11px] font-semibold ${isError ? 'text-rose-700' : 'text-emerald-700'}`}>{message}</p>}
    </section>
  );
};
