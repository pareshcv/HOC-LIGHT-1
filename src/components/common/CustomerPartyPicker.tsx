import React, { useEffect, useRef, useState } from 'react';
import type { Customer } from '../../types';

export type PartyValue = { id?: string; shopName?: string; fullName?: string; mobile?: string };
export function CustomerPartyPicker({ value, onChange, disabled = false }: {
  value: PartyValue; onChange: (customer: Customer) => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [records, setRecords] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setLoading(true); setError(''); setRecords([]); setActive(0);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ limit: '50' });
      if (query.trim()) params.set('q', query.trim());
      fetch('/api/customers?' + params, { signal: controller.signal })
        .then(async response => {
          if (!response.ok) throw new Error('Could not load the customer directory.');
          const data = await response.json();
          if (!controller.signal.aborted) setRecords(Array.isArray(data) ? data : data.records || []);
        }).catch(error => { if (!controller.signal.aborted) setError(error.message || 'Search failed.'); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [open, query]);
  const choose = (customer: Customer) => { onChange(customer); setOpen(false); setQuery(''); };
  return <div ref={root} className="relative space-y-1" onBlur={event => {
    if (!root.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
  }}>
    <label className="text-xs font-bold" htmlFor="inquiry-party-search">Party</label>
    <input id="inquiry-party-search" role="combobox" aria-expanded={open} aria-controls="inquiry-party-options"
      aria-activedescendant={open && records[active] ? 'party-option-' + active : undefined}
      disabled={disabled} value={open ? query : (value.shopName || value.fullName || '')}
      placeholder="Search party, contact or mobile" className="w-full rounded-lg border px-3 py-2 text-sm"
      onFocus={() => { setQuery(''); setOpen(true); }} onClick={() => setOpen(true)}
      onChange={event => { setQuery(event.target.value); setOpen(true); }}
      onKeyDown={event => {
        if (event.key === 'Escape') { setOpen(false); event.stopPropagation(); }
        if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); setActive(i => Math.min(i + 1, Math.max(0, records.length - 1))); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setActive(i => Math.max(0, i - 1)); }
        if (event.key === 'Enter' && open && records[active]) { event.preventDefault(); choose(records[active]); }
      }} />
    {open && <div id="inquiry-party-options" role="listbox" className="absolute z-30 max-h-56 w-full overflow-y-auto rounded-lg border p-1 shadow-xl"
      style={{ background: 'var(--theme-surface-3)', color: 'var(--theme-surface-text-3)' }}>
      {loading ? <p className="p-2 text-xs">Searching…</p> : error ? <p role="alert" className="p-2 text-xs">{error}</p> :
        !records.length ? <p className="p-2 text-xs">No matching parties</p> : records.map((customer, index) =>
          <button key={customer.id} id={'party-option-' + index} role="option" aria-selected={active === index} type="button"
            className="block w-full rounded px-2 py-2 text-left text-sm" style={active === index ? { background: 'var(--theme-button-secondary)' } : undefined}
            onMouseDown={event => event.preventDefault()} onClick={() => choose(customer)}>
            <strong>{customer.shopName || customer.fullName}</strong><span className="block text-xs">{customer.fullName} · {customer.mobile} · {customer.city}</span>
          </button>)}
    </div>}
  </div>;
}
