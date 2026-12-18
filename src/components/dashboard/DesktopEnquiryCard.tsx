import React, { useId, useState } from 'react';
import { ChevronDown, MessageSquare, Phone, Trash2 } from 'lucide-react';
import type { EnquiryRecord } from '../../types';
import { getAlternatingOrderCardClass } from '../../utils/universalOrderItemUtils';
import { OrderCardItemMatrix } from './OrderCardItemMatrix';

export function DesktopEnquiryCard({ enquiry: enq, name, showContactName, index, onDelete }: {
  enquiry: EnquiryRecord; name: string; showContactName: boolean; index: number; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const phone = enq.customerPhone?.replace(/[^0-9+]/g, '') || '';
  const logged = new Date(enq.createdAt).toLocaleString();
  const statusClass = enq.status === 'converted' ? 'bg-emerald-100 text-emerald-800' :
    enq.status === 'contacted' ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-900';
  const items = enq.inquiryItems?.length ? enq.inquiryItems : [{
    modelNumber: enq.modelNumber || enq.productModel,
    productName: enq.productName || enq.modelNumber || enq.productModel || 'Inquiry item',
    variant: enq.selectedVariant, quantity: enq.quantity || 1, unit: (enq as any).unit || 'Pcs',
    quotedPrice: (enq as any).quotedPrice ?? (enq as any).quotePrice
  }];
  return <div data-desktop-enquiry-card data-enquiry-id={enq.id} data-theme-order-card="true"
    className={`rounded-xl border shadow-2xs ${getAlternatingOrderCardClass(index)}`}>
    <div data-desktop-enquiry-row>
      <button type="button" data-desktop-enquiry-heading aria-expanded={open} aria-controls={detailId}
        onClick={() => setOpen(value => !value)}>
        <strong title={name}>{name}</strong>
        {showContactName && <span title={enq.customerName}>Contact: {enq.customerName}</span>}
        {enq.createdByName && <span title={enq.createdByName}>Created by: {enq.createdByName}</span>}
        {enq.city && <span title={enq.city}>{enq.city}</span>}
        <span data-desktop-enquiry-item title={items.map(item => item.productName || item.modelNumber || 'Inquiry item').join(', ')}>
          {items[0].productName || items[0].modelNumber || 'Inquiry item'}{items.length > 1 ? ` +${items.length - 1}` : ''}
        </span>
        <span data-desktop-enquiry-logged title={logged}>{logged}</span>
        <span className={`rounded-md px-2 py-0.5 font-bold uppercase ${statusClass}`}>{enq.status || 'pending'}</span>
        <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </button>
      <div data-desktop-enquiry-actions>
        {phone && <a href={`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${enq.customerName || 'Sir/Madam'}, thank you for your enquiry regarding ${enq.modelNumber || ''} on HOC Lighting Solution.`)}`}
          target="_blank" rel="noopener noreferrer" data-theme-button="success" aria-label="WhatsApp chat" title="WhatsApp chat"><MessageSquare size={16} /></a>}
        {phone && <a href={`tel:${phone}`} aria-label="Call" title="Call"><Phone size={16} /></a>}
        <button type="button" data-theme-button="delete" onClick={onDelete} title="Delete this enquiry"><Trash2 size={16} /> Delete</button>
      </div>
    </div>
    <div id={detailId} data-desktop-enquiry-detail hidden={!open}>
      {open && <>
        <p className="text-xs">Source: {enq.source || 'Website'}</p>
        <OrderCardItemMatrix order={enq} items={items} compact showItemsImmediately showQuotedPrice />
        {!enq.inquiryItems?.some(item => item.quotedPrice !== undefined && item.quotedPrice !== null && item.quotedPrice !== '') &&
          Number((enq as any).quotedAmount) > 0 && <p className="text-right text-xs font-bold">
            Quoted total ₹{Number((enq as any).quotedAmount).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>}
        {enq.message && <p className="text-xs break-words">{enq.message}</p>}
      </>}
    </div>
  </div>;
}
