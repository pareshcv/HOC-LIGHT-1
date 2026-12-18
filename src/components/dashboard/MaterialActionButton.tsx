import React from 'react';
import { Boxes, Pencil } from 'lucide-react';

/** Shared material action appearance for Factory Head and Storekeeper cards. */
export function MaterialActionButton({ kind, onClick, workflowAction }: {
  kind: 'issue' | 'update'; onClick: () => void; workflowAction?: string;
}) {
  return <button type="button" data-material-card-action={kind} data-theme-foreground="fixed"
    data-workflow-action={workflowAction} onClick={onClick}>
    <span data-material-action-icons aria-hidden="true">
      <Boxes size={19} />
      {kind === 'update' && <Pencil size={14} />}
    </span>
    <span>{kind === 'issue' ? 'Issue Material' : 'Update Mat Req'}</span>
  </button>;
}
