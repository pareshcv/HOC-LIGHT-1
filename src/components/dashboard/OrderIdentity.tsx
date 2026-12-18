import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

export async function copyOrderReference(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch { /* Use the selection fallback on older or restricted browsers. */ }
  const field = document.createElement('textarea');
  field.value = value;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.appendChild(field);
  field.select();
  try { return document.execCommand('copy'); }
  finally { field.remove(); }
}

export function OrderReference({ id }: { id: string | number }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  return <span className="inline-flex min-w-0 items-center gap-1">
    <button type="button" className="inline-flex min-w-0 items-center gap-1 break-all text-left font-mono text-xs font-bold underline underline-offset-2"
      aria-label={`Copy order ${id}`} onClick={async () => {
        let copied = false;
        try { copied = await copyOrderReference(String(id)); } catch { /* Report copy failure. */ }
        setStatus(copied ? 'copied' : 'failed');
        window.setTimeout(() => setStatus('idle'), 1800);
      }}>
      Order #{id} {status === 'copied' ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
    </button>
    <span role="status" className="text-[10px]">{status === 'copied' ? 'Copied' : status === 'failed' ? 'Copy unavailable' : ''}</span>
  </span>;
}

export function OrderIdentity({ order, inquiry = false, showMeta = false }: { order: any; inquiry?: boolean; showMeta?: boolean }) {
  const name = order.customerShopName || order.shopName || order.companyName || order.customerName || '—';
  const city = order.customerCity || order.city || '';
  const mobile = order.customerMobile || order.customerPhone || order.mobile || '';
  const id = order.masterOrderId || order.id;
  return <div className="rounded-lg border border-current/20 px-2.5 py-1.5 text-xs">
    <div className="font-bold text-sm">{name}{city ? ` · ${city}` : ''}</div>
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
      {mobile && <span>Mo - {mobile}</span>}
      {inquiry ? <span className="font-mono">Inquiry #{id}</span> : <OrderReference id={id} />}
    </div>
    {showMeta && <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 opacity-80">{order.salesRepName && <span>{order.salesRepName}</span>}<span>{order.date} {order.time}</span></div>}
  </div>;
}
