import React from 'react';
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
