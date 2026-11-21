import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

type Notice = { id: number; title: string; message: string; kind: 'success' | 'error' };

export const reportBackgroundAction = (notice: Omit<Notice, 'id'>) => {
  window.dispatchEvent(new CustomEvent('hoc:background-action-result', { detail: notice }));
};

export const BackgroundActionNotice: React.FC = () => {
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let nextId = 0;
    const onNotice = (event: Event) => {
      const detail = (event as CustomEvent).detail || {};
      const id = ++nextId;
      setNotice({
        id,
        title: String(detail.title || (detail.kind === 'error' ? 'Action failed' : 'Saved')),
        message: String(detail.message || ''),
        kind: detail.kind === 'error' ? 'error' : 'success'
      });
      window.setTimeout(() => setNotice(current => current?.id === id ? null : current), 9000);
    };
    window.addEventListener('hoc:background-action-result', onNotice);
    return () => window.removeEventListener('hoc:background-action-result', onNotice);
  }, []);

  if (!notice) return null;
  const isError = notice.kind === 'error';
  return (
    <div className="fixed bottom-4 right-4 z-[10020] w-[min(92vw,420px)]" role={isError ? 'alert' : 'status'} aria-live={isError ? 'assertive' : 'polite'}>
      <section data-theme-surface-level="2" className={`rounded-2xl border p-4 shadow-2xl ${isError ? 'border-rose-500' : 'border-emerald-500'}`}>
        <div className="flex items-start gap-3">
          {isError ? <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />}
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-black" style={{ color: 'var(--theme-surface-heading-2, #0f172a)' }}>{notice.title}</h2>
            <p className="mt-1 whitespace-pre-wrap text-sm" style={{ color: 'var(--theme-surface-body-2, var(--theme-surface-text-2, #334155))' }}>{notice.message}</p>
          </div>
          <button type="button" aria-label="Close message" onClick={() => setNotice(null)} className="rounded-lg p-1 text-rose-700 hover:bg-rose-50">
            <X className="h-4 w-4" />
          </button>
        </div>
      </section>
    </div>
  );
};
