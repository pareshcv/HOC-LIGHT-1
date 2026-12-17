import React, { useState } from 'react';
import { MessageSquare, Phone, Trash2 } from 'lucide-react';
import type { EnquiryRecord } from '../../types';
import { OrderCardItemMatrix } from './OrderCardItemMatrix';

export function MobileEnquiryCard({ enquiry: enq, name, onDelete }: {
  enquiry: EnquiryRecord; name: string; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const items = enq.inquiryItems?.length ? enq.inquiryItems : [{
    modelNumber: enq.modelNumber || enq.productModel,
    productName: enq.productName || enq.modelNumber || enq.productModel || 'Inquiry item',
    variant: enq.selectedVariant, quantity: enq.quantity || 1, unit: (enq as any).unit || 'Pcs',
    quotedPrice: (enq as any).quotedPrice ?? (enq as any).quotePrice
  }];
  const phone = enq.customerPhone?.replace(/[^0-9+]/g, '') || '';
  return <div data-mobile-enquiry-card data-theme-order-card="true"
    data-enquiry-id={enq.id} onClick={event => {
      if (!(event.target as Element).closest('button, a, input, select, [data-enquiry-detail]')) setOpen(value => !value);
    }}>
    <button type="button" data-enquiry-heading aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <span><strong>{name}</strong><small>{enq.city}</small></span>
      <span><small>Logged {new Date(enq.createdAt).toLocaleString('en-IN')}</small><small>{enq.createdByName}</small></span>
    </button>
    <div data-enquiry-actions>
      <span className="rounded-full border border-current/25 px-2 py-1 text-[10px] font-bold uppercase">{enq.status}</span>
      {phone && <a href={`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Hello ${enq.customerName || 'Sir/Madam'}, thank you for your enquiry regarding ${enq.modelNumber || ''}.`)}`}
        target="_blank" rel="noopener noreferrer" aria-label="WhatsApp chat"><MessageSquare size={15}/></a>}
      {phone && <a href={`tel:${phone}`} aria-label="Call"><Phone size={15}/></a>}
      <button type="button" onClick={onDelete} aria-label="Delete inquiry"><Trash2 size={15}/></button>
    </div>
    {open && <div data-enquiry-detail>
      <p className="text-xs">Source: {enq.source || 'Website'}{enq.customerName ? ` · ${enq.customerName}` : ''}</p>
      <OrderCardItemMatrix order={enq} items={items} compact showItemsImmediately showQuotedPrice />
    </div>}
  </div>;
}
