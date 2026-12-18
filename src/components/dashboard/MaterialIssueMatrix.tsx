import React from 'react';
import { MatrixScrollContainer } from '../common/MatrixScrollContainer';

export type MaterialColumn = { label: string; metric?: 'order' | 'physical' | 'toProduce' | 'produced' | 'billed' };
export type MaterialRow = { id: string; description: React.ReactNode; values: React.ReactNode[] };

/** Shared, internally scrollable material table for issue and revision dialogs. */
export function MaterialIssueMatrix({ columns, rows, totals }: {
  columns: MaterialColumn[]; rows: MaterialRow[]; totals?: React.ReactNode[];
}) {
  return <div data-material-issue-matrix>
    <MatrixScrollContainer itemMatrix maxHeightClass="max-h-64" label="Material issue quantities">
      <table data-theme-order-matrix>
        <thead><tr><th scope="col">#</th><th scope="col">Item description</th>
          {columns.map(c => <th key={c.label} scope="col" data-theme-metric={c.metric} data-theme-foreground={c.metric ? 'fixed' : undefined}>{c.label}</th>)}
        </tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id}><th scope="row">{index + 1}</th><td>{row.description}</td>
          {row.values.map((value, i) => <td key={columns[i].label} data-theme-metric={columns[i].metric} data-theme-foreground={columns[i].metric ? 'fixed' : undefined}>{value}</td>)}
        </tr>)}</tbody>
        {totals && <tfoot><tr data-theme-order-total-row data-theme-foreground="fixed"><th scope="row" colSpan={2}>Total</th>
          {totals.map((value, i) => <td key={columns[i].label} data-theme-metric={columns[i].metric} data-theme-foreground="fixed">{value}</td>)}
        </tr></tfoot>}
      </table>
    </MatrixScrollContainer>
  </div>;
}
