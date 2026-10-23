import React from 'react';
import { formatUniversalItemLine } from '../../utils/universalOrderItemUtils';

export function PiLinePriceTable({ revision }: { revision: any }) {
  if (!revision?.linePrices?.length) return null;
  return <div className="overflow-auto rounded-xl border border-indigo-200 bg-white">
    <p className="p-2 text-xs font-bold text-indigo-900">PI revision #{revision.revisionNumber} · {revision.verified && revision.isCurrentApproved ? 'Approved' : 'Pending verification'} · Recorded line values</p>
    <table className="min-w-[600px] w-full text-xs text-left"><thead className="bg-indigo-50"><tr>{['Item', 'PI Quantity', 'PI Unit Rate', 'PI Line Amount'].map(s => <th key={s} className="p-2">{s}</th>)}</tr></thead>
      <tbody>{revision.linePrices.map((line: any) => <tr key={line.itemId} className="border-t border-slate-100"><td className="p-2">{line.specification}</td><td className="p-2">{line.quantity}</td><td className="p-2">₹{line.unitPrice}</td><td className="p-2">₹{line.amount}</td></tr>)}</tbody>
    </table>
    <p className="p-2 text-xs text-slate-500">Line amounts exclude additional taxes/freight unless included in the entered unit rate. The PI document remains the complete commercial record.</p>
  </div>;
}

export function PiLinePriceEditor({ items, values, onChange }: { items: any[]; values: Record<string, { quantity: string; unitPrice: string }>; onChange: (values: Record<string, { quantity: string; unitPrice: string }>) => void }) {
  return <div className="overflow-auto rounded-xl border border-indigo-200 p-3">
    <h4 className="text-xs font-bold">Record PI line rates (optional)</h4><p className="mb-2 text-xs text-slate-500">Enter values from this PI document. Leave both fields blank for document-only pricing. Sales verification approves the entered snapshot together with the document.</p>
    <table className="min-w-[600px] w-full text-xs"><thead><tr><th className="p-2 text-left">Item</th><th>PI Quantity</th><th>PI Unit Rate (₹)</th></tr></thead><tbody>{items.filter(i => !i.isRejected && !i.rejected && i.status !== 'rejected').map((item, index) => <tr key={item.id || index}>
      <td className="p-2">{formatUniversalItemLine(item, { includeQuantity: false })}{!item.id && <span className="text-amber-700"> · Item ID missing; document-only pricing</span>}</td>
      {(['quantity', 'unitPrice'] as const).map(key => <td key={key} className="p-1"><input type="number" min="0" step="any" disabled={!item.id} aria-label={`PI ${key} ${item.id || index}`} value={values[item.id]?.[key] ?? ''} onChange={e => onChange({ ...values, [item.id]: { quantity: values[item.id]?.quantity ?? '', unitPrice: values[item.id]?.unitPrice ?? '', [key]: e.target.value } })} className="w-28 rounded border border-slate-300 p-2" /></td>)}
    </tr>)}</tbody></table>
  </div>;
}
