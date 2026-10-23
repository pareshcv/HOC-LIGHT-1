import { PiLinePriceTable } from './PiLinePriceTable';
import React from 'react';
import { getApprovedPi } from '../../utils/accountingProvenance';

export function AccountingCommercialReference({ order }: { order: any }) {
  const pi = getApprovedPi(order);
  return <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950 space-y-1">
    <div><strong>Approved PI:</strong> {pi ? <>Revision #{pi.revisionNumber} · {pi.id} {pi.piFileUrl && <a href={pi.piFileUrl} target="_blank" rel="noopener noreferrer" className="underline">View approved document</a>}</> : 'No verified current approval recorded'}</div>
    <PiLinePriceTable revision={pi} />
    <div>Quoted rates are references. Use the approved PI document for final rates.</div>
    <div><strong>Invoice:</strong> {order.invoiceNumber || 'Not recorded'} · <strong>Invoiced amount:</strong> {order.invoiceAmount !== undefined && order.invoiceAmount !== null ? `₹${order.invoiceAmount}` : 'Not recorded'}</div>
    {(order.stockJvRecords || []).map((jv: any) => <div key={jv.id}>JV {jv.jvNumber} · PI at posting: {jv.approvedPiReference ? `Revision #${jv.approvedPiReference.revisionNumber} (${jv.approvedPiReference.id})` : 'Historical reference not recorded'}</div>)}
  </div>;
}
