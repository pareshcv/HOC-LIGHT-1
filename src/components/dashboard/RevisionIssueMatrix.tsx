import React from 'react';
import { Send, Split } from 'lucide-react';
import { MaterialIssueMatrix } from './MaterialIssueMatrix';
import type { RevisionLine } from '../../utils/orderQuantityRevision';

export function MaterialForwardModes({ mode, onModeChange }: {
  mode: 'FULL' | 'PARTIAL'; onModeChange: (mode: 'FULL' | 'PARTIAL') => void;
}) {
  return <div data-material-forward-modes className="mt-2 grid grid-cols-2 gap-2">
    <button type="button" data-material-forward-mode="full" aria-pressed={mode === 'FULL'} onClick={() => onModeChange('FULL')}><Send size={16} aria-hidden="true" /> Full forward</button>
    <button type="button" data-material-forward-mode="partial" aria-pressed={mode === 'PARTIAL'} onClick={() => onModeChange('PARTIAL')}><Split size={16} aria-hidden="true" /> Partial forward</button>
  </div>;
}

/** Same material columns and scrolling on phones and desktop. */
export function MobileRevisionIssueMatrix({ lines, balances, amounts, mode, onModeChange, onAmountChange }: {
  lines: RevisionLine[]; balances: Record<string, number>; amounts: Record<string, string>;
  mode: 'FULL' | 'PARTIAL'; onModeChange: (mode: 'FULL' | 'PARTIAL') => void;
  onAmountChange: (id: string, value: string) => void;
}) {
  return <div data-revision-issue-matrix-mobile>
    <div data-revision-mobile-matrix-frame>
    <MaterialIssueMatrix columns={[
      { label: 'Ordered', metric: 'order' }, { label: 'Required', metric: 'toProduce' },
      { label: 'Issued', metric: 'produced' }, { label: 'Balance', metric: 'physical' },
      { label: 'To issue', metric: 'billed' }
    ]} rows={lines.map(line => ({
      id: line.id, description: line.label,
      values: [`${line.ordered} ${line.unit}`, line.required, line.issued, balances[line.id] ?? 0,
        mode === 'PARTIAL' ? <input type="number" min="0" max={balances[line.id] ?? 0} step="any"
          aria-label={`Issue quantity for ${line.label}`} value={amounts[line.id] ?? ''}
          onChange={event => onAmountChange(line.id, event.target.value)} /> : amounts[line.id] ?? '0']
    }))} />
    </div>
    <MaterialForwardModes mode={mode} onModeChange={onModeChange} />
  </div>;
}
