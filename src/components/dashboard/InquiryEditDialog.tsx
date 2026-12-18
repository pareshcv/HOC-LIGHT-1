import React, { useState } from 'react';
import { CustomerPartyPicker, type PartyValue } from '../common/CustomerPartyPicker';
import { UniversalActionButton } from '../common/UniversalActionButton';
import { OrderEditItemsEditor } from './OrderEditItemsEditor';
import type { EnquiryRecord } from '../../types';

export type InquiryEditValues = { items: any[]; customerId?: string; needChangeInPi: boolean; generatePiHere: boolean };

export function InquiryEditDialog({ inquiry, initialItems, onClose, onSave }: {
  inquiry: EnquiryRecord;
  initialItems: any[];
  onClose: () => void;
  onSave: (values: InquiryEditValues) => Promise<void>;
}) {
  const [items, setItems] = useState<any[]>(() => initialItems.map(item => ({ ...item })));
  const [party, setParty] = useState<PartyValue>({ id: inquiry.customerId, shopName: inquiry.customerShopName, fullName: inquiry.customerName });
  const [showPrice, setShowPrice] = useState(false);
  const [revisePi, setRevisePi] = useState(false);
  const [generatePi, setGeneratePi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    if (saving) return;
    const active = items.filter(item => !item.isRejected && !item.rejected && item.status !== 'rejected');
    if (!active.length || active.some(item => !String(item.description || item.customName || item.productName || '').trim() ||
      !item.supplyType || !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1)) {
      setError('Each active line needs a supply type, description and positive whole quantity.');
      return;
    }
    setSaving(true); setError('');
    try { await onSave({ items, customerId: party.id !== inquiry.customerId ? party.id : undefined, needChangeInPi: revisePi || generatePi, generatePiHere: generatePi }); onClose(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not save inquiry.'); }
    finally { setSaving(false); }
  };
  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-2 sm:p-5" role="dialog" aria-modal="true" aria-label="Edit inquiry">
    <div data-theme-surface-level="2" className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div><h2 className="font-bold">Edit Inquiry</h2><p className="text-xs">{inquiry.id}</p></div>
        <UniversalActionButton action="close" label="Close edit inquiry" disabled={saving} onClick={onClose} />
      </header>
      <div className="min-h-0 space-y-3 overflow-y-auto p-3 sm:p-4">
        <CustomerPartyPicker value={party} disabled={saving} onChange={setParty} />
        <OrderEditItemsEditor title="Inquiry Line Items" items={items} onItemsChange={setItems}
          showPriceFields={showPrice} onShowPriceFieldsChange={setShowPrice} />
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={revisePi} onChange={e => { setRevisePi(e.target.checked); if (!e.target.checked) setGeneratePi(false); }} /> Request PI revision</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={generatePi} onChange={e => { setGeneratePi(e.target.checked); if (e.target.checked) setRevisePi(true); }} /> Generate PI here</label>
        {error && <p role="alert" className="text-sm font-semibold">{error}</p>}
      </div>
      <footer className="flex justify-end gap-2 border-t p-3">
        <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border px-3 py-2 text-sm">Cancel</button>
        <button type="button" disabled={saving} data-theme-button="success" onClick={() => void save()} className="rounded-lg px-4 py-2 text-sm font-bold">{saving ? 'Saving…' : 'Save inquiry'}</button>
      </footer>
    </div>
  </div>;
}
