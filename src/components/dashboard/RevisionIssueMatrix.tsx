import React from 'react';
import { PackageCheck, Split } from 'lucide-react';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';
import type { RevisionLine } from '../../utils/orderQuantityRevision';

/** Desktop item matrix for the existing quantity-revision issue action. */
export function RevisionIssueMatrix({ lines, amounts, onAmountChange }: {
  lines: RevisionLine[];
  amounts: Record<string, string>;
  onAmountChange: (id: string, value: string) => void;
}) {
  return <div data-revision-issue-matrix>
    <MatrixScrollContainer itemMatrix label="Material issue quantities">
      <table className="w-full border-collapse text-left text-sm">
        <thead><tr><th scope="col">#</th><th scope="col">Item spec</th><th scope="col">Ordered</th>
          <th scope="col">Required</th><th scope="col">Issued</th><th scope="col">Unit</th><th scope="col">Issue quantity</th></tr></thead>
        <tbody>{lines.map((line, index) => <tr key={line.id}>
          <th scope="row">{index + 1}</th><td>{line.label}</td><td>{line.ordered}</td><td>{line.required}</td>
          <td>{line.issued}</td><td>{line.unit}</td><td>
            <input type="number" min="0" step="any" aria-label={`Issue quantity for ${line.label}, row ${index + 1}`}
              value={amounts[line.id] ?? ''} onChange={event => onAmountChange(line.id, event.target.value)} />
          </td>
        </tr>)}</tbody>
      </table>
    </MatrixScrollContainer>
  </div>;
}

export function MobileRevisionIssueMatrix({ lines, balances, amounts, mode, onModeChange, onAmountChange }: {
  lines: RevisionLine[]; balances: Record<string, number>; amounts: Record<string, string>;
  mode: 'FULL' | 'PARTIAL'; onModeChange: (mode: 'FULL' | 'PARTIAL') => void;
  onAmountChange: (id: string, value: string) => void;
}) {
  return <div data-revision-issue-matrix-mobile>
    <div data-revision-mobile-matrix-frame>
    <MatrixScrollContainer itemMatrix label="Material issue quantities">
      <table data-theme-order-matrix className="border-collapse text-left text-xs">
        <thead><tr><th>#</th><th>Item description</th>
        <th data-theme-metric="order">Ordered</th><th data-theme-metric="toProduce">Required</th>
        <th data-theme-metric="produced">Issued</th><th data-theme-metric="physical">Balance</th>
        <th data-theme-metric="billed">To issue</th></tr></thead>
        <tbody>{lines.map((line, index) => <tr key={line.id}>
          <th scope="row">{index + 1}</th><td>{line.label}</td><td data-theme-metric="order">{line.ordered} {line.unit}</td>
          <td data-theme-metric="toProduce">{line.required}</td><td data-theme-metric="produced">{line.issued}</td><td data-theme-metric="physical">{balances[line.id] ?? 0}</td>
          <td data-theme-metric="billed">{mode === 'PARTIAL' ? <input type="number" min="0" max={balances[line.id] ?? 0} step="any"
            aria-label={`Issue quantity for ${line.label}, row ${index + 1}`}
            value={amounts[line.id] ?? ''} onChange={event => onAmountChange(line.id, event.target.value)} />
            : amounts[line.id] ?? '0'}</td>
        </tr>)}</tbody>
      </table>
    </MatrixScrollContainer>
    </div>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" data-material-forward-mode="full" aria-pressed={mode === 'FULL'} onClick={() => onModeChange('FULL')}><PackageCheck size={16} aria-hidden="true" /> Full forward</button>
      <button type="button" data-material-forward-mode="partial" aria-pressed={mode === 'PARTIAL'} onClick={() => onModeChange('PARTIAL')}><Split size={16} aria-hidden="true" /> Partial forward</button>
    </div>
  </div>;
}
