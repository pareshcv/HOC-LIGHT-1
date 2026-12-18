import React from 'react';
import { formatPiPaymentAmount, getPiPaymentDisplayRows } from '../../utils/piPaymentPresentation';

export function PiPaymentSummary({ payment }: { payment: Record<string, any> | null | undefined }) {
  const rows = getPiPaymentDisplayRows(payment);
  if (!rows.length) return null;
  return <div data-pi-payment-summary className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-current/20 px-2.5 py-1.5 text-xs">
    {rows.map(({ label, amount }) => <span key={label} className="whitespace-nowrap">
      <span className="opacity-75">{label} </span><strong className="font-mono font-bold">{formatPiPaymentAmount(amount)}</strong>
    </span>)}
  </div>;
}
