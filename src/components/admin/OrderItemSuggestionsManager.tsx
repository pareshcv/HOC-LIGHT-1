import React, { useEffect, useMemo, useState } from 'react';
import { Download, FileUp, RefreshCw, Upload } from 'lucide-react';

type SuggestionRow = { id: string; value: string };
type ImportRow = { id?: string; supplyType: 'Finish' | 'Housing'; value: string };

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
  const [activeType, setActiveType] = useState<'Finish' | 'Housing'>('Finish');
  const [rows, setRows] = useState<SuggestionRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selectedFile, setSelectedFile] = useState('');
  const [previewRows, setPreviewRows] = useState<ImportRow[] | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadRows = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/crm/admin/order-item-suggestions?supplyType=${activeType}`);
      const data = await response.json();
      if (!response.ok || !Array.isArray(data.suggestions)) {
        throw new Error(data.error || 'Could not load suggestions.');
      }
      setRows(data.suggestions.map((item: any) => ({ id: String(item.id), value: String(item.value || '') })));
    } catch (err: any) {
      setError(err?.message || 'Could not load suggestions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPreviewRows(null);
    setSelectedFile('');
    setSuccess('');
    void loadRows();
  }, [activeType]);

  const existingById = useMemo(() => new Map(rows.map(item => [item.id, item.value])), [rows]);
  const previewStats = useMemo(() => {
    if (!previewRows) return null;
    const sentIds = new Set(previewRows.map(item => item.id).filter((id): id is string => Boolean(id)));
    let updated = 0;
    for (const item of previewRows) {
      if (item.id && existingById.has(item.id) && normalized(existingById.get(item.id) || '') !== normalized(item.value)) updated++;
    }
    return {
      total: previewRows.length,
      added: previewRows.filter(item => !item.id).length,
      updated,
      removed: rows.filter(item => !sentIds.has(item.id)).length
    };
  }, [previewRows, existingById, rows]);

  const downloadCsv = () => {
    const content = [
      ['id', 'supply_type', 'suggestion_text'].join(','),
      ...rows.map(item => [item.id, activeType, item.value].map(csvCell).join(','))
    ].join('\r\n');
    const blob = new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${activeType.toLowerCase()}-order-suggestions.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleFile = async (file?: File) => {
    setError('');
    setSuccess('');
    setPreviewRows(null);
    setSelectedFile(file?.name || '');
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.csv') || file.size > 5 * 1024 * 1024) {
      setError('Choose a CSV file under 5 MB.');
      return;
    }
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
      const nextRows: ImportRow[] = [];
      parsed.slice(1).forEach((values, index) => {
        const rowNumber = index + 2;
        const [rawId = '', rawType = '', rawValue = ''] = values;
        const id = rawId.trim();
        const type = rawType.trim().toLowerCase();
        const value = rawValue.normalize('NFKC').trim().replace(/\s+/g, ' ');
        if (id && !/^\d+$/.test(id)) issues.push(`Row ${rowNumber}: ID must be a number or blank for a new suggestion.`);
        else if (id && !existingById.has(id)) issues.push(`Row ${rowNumber}: ID ${id} is not in the current ${activeType} list. Download a fresh file and retry.`);
        else if (id && seenIds.has(id)) issues.push(`Row ${rowNumber}: ID ${id} appears more than once.`);
        if (!['finish', 'housing'].includes(type) || type !== activeType.toLowerCase()) issues.push(`Row ${rowNumber}: supply_type must be ${activeType} in this tab.`);
        if (value.length < 2 || value.length > 255) issues.push(`Row ${rowNumber}: suggestion text must be 2–255 characters.`);
        const key = normalized(value);
        if (key && seenValues.has(key)) issues.push(`Row ${rowNumber}: duplicate suggestion text.`);
        if (id) seenIds.add(id);
        if (key) seenValues.add(key);
        if (value.length >= 2 && value.length <= 255 && ['finish', 'housing'].includes(type) && type === activeType.toLowerCase()) {
          nextRows.push({ ...(id ? { id } : {}), supplyType: activeType, value });
        }
      });
      if (issues.length) throw new Error(issues.slice(0, 12).join(' '));
      setPreviewRows(nextRows);
    } catch (err: any) {
      setError(err?.message || 'Could not read this CSV file.');
    }
  };

  const importCsv = async () => {
    if (!previewRows || saving) return;
    const removalCount = previewStats?.removed || 0;
    if (!window.confirm(`Replace the ${activeType} suggestion list with the ${previewRows.length} rows in this file?${removalCount ? ` This removes ${removalCount} existing row(s) not in the file.` : ''}`)) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/crm/admin/order-item-suggestions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ supplyType: activeType, items: previewRows })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not import suggestions.');
      setSuccess(`${activeType}: ${data.total} total; ${data.created} added, ${data.updated} updated, ${data.removed} removed.`);
      setPreviewRows(null);
      setSelectedFile('');
      await loadRows();
    } catch (err: any) {
      setError(err?.message || 'Could not import suggestions.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="order-item-suggestion-settings" className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm space-y-4">
      <div>
        <h2 className="text-lg font-black text-slate-900">Order Description Suggestions</h2>
        <p className="mt-1 text-xs text-slate-600">Manage the autocomplete lists used in order and inquiry item-description fields. Each tab updates only its own list.</p>
      </div>

      <div role="tablist" aria-label="Suggestion category" className="flex gap-2">
        {(['Finish', 'Housing'] as const).map(type => (
          <button
            key={type}
            type="button"
            role="tab"
            aria-selected={activeType === type}
            onClick={() => setActiveType(type)}
            className={`rounded-xl border px-4 py-2 text-xs font-bold ${activeType === type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
          >
            {type} Suggestions
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={downloadCsv} disabled={loading || rows.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          <Download className="h-4 w-4" /> Download {activeType} CSV
        </button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800">
          <FileUp className="h-4 w-4" /> Choose Updated CSV
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={event => { void handleFile(event.currentTarget.files?.[0]); event.currentTarget.value = ''; }} />
        </label>
        {loading && <RefreshCw className="h-4 w-4 animate-spin text-slate-500" aria-label="Loading suggestions" />}
        {selectedFile && <span className="text-xs text-slate-600">{selectedFile}</span>}
      </div>

      <p className="text-[11px] text-slate-600">Download the current list, edit suggestion_text in Excel, and upload the saved CSV. Keep IDs for existing rows; leave ID blank for a new row. Rows removed from this file will be removed from this category after you confirm.</p>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</p>}
      {success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-800">{success}</p>}

      {previewStats && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
          <strong>Import preview:</strong> {previewStats.total} rows; {previewStats.added} new; {previewStats.updated} edited; {previewStats.removed} existing rows will be removed.
          <button type="button" onClick={() => void importCsv()} disabled={saving} className="ml-3 inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 font-bold text-slate-950 disabled:opacity-50">
            {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            Confirm Import
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-600"><tr><th className="px-3 py-2">ID</th><th className="px-3 py-2">{activeType} suggestion</th></tr></thead>
          <tbody>
            {rows.map(item => <tr key={item.id} className="border-t border-slate-100"><td className="px-3 py-2 font-mono text-slate-500">{item.id}</td><td className="px-3 py-2 font-medium text-slate-900">{item.value}</td></tr>)}
            {!loading && rows.length === 0 && <tr><td colSpan={2} className="px-3 py-6 text-center text-slate-500">No {activeType} suggestions found.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
};
