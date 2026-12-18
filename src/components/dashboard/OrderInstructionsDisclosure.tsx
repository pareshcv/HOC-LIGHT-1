import React, { useEffect, useState } from 'react';
import { formatInstructionByline } from '../../utils/instructionHistoryUtils';
import { getDisplayOrderInstructions } from '../../utils/orderInstructionDisplay';

export function OrderInstructionsDisclosure({ order, loadOnOpen = false }: { order: any; loadOnOpen?: boolean }) {
  const [opened, setOpened] = useState(false);
  const [loaded, setLoaded] = useState<{ id: string; order?: any; error?: boolean }>({ id: '' });
  const [attempt, setAttempt] = useState(0);
  const id = String(order?.id || '');
  useEffect(() => {
    if (!id || (loadOnOpen && !opened)) return;
    const controller = new AbortController();
    fetch(`/api/orders/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error('Order details unavailable');
        const payload = await response.json();
        if (!controller.signal.aborted) setLoaded({ id, order: payload.order || payload });
      })
      .catch(() => { if (!controller.signal.aborted) setLoaded({ id, error: true }); });
    return () => controller.abort();
  }, [id, attempt, loadOnOpen, opened]);
  const current = loaded.id === id ? loaded : undefined;
  const entries = getDisplayOrderInstructions(current?.order || order);
  if (!entries.length && !current?.error && !loadOnOpen) return null;
  return <details key={id} onToggle={event => { if (event.currentTarget.open) setOpened(true); }} className="rounded-xl border border-current/20 px-3 py-2 text-xs">
    <summary className="cursor-pointer font-bold">Order Instructions{entries.length ? ` (${entries.length})` : ''}</summary>
    {current?.error && <button type="button" className="mt-2 underline" onClick={() => { setLoaded({ id: '' }); setAttempt(n => n + 1); }}>Retry loading instructions</button>}
    <div className="mt-2 space-y-2">
      {entries.map(entry => <div key={entry.id} className="border-t border-current/15 pt-2">
        <div className="flex flex-wrap justify-between gap-1">
          <strong>{entry.stageLabel?.startsWith('Part ') ? entry.stageLabel + ' · ' : ''}{formatInstructionByline(entry)}</strong>
          {entry.createdAt && Number.isFinite(Date.parse(entry.createdAt)) && <time>{new Date(entry.createdAt).toLocaleString('en-IN')}</time>}
        </div>
        <p className="mt-1 whitespace-pre-wrap break-words">{entry.instruction}</p>
      </div>)}
    </div>
  </details>;
}
