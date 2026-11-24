import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  title: string;
  onCancel: () => void;
  busy?: boolean;
  children: React.ReactNode;
}

export const photoFrameArea = 'grid min-h-0 flex-1 place-items-center overflow-hidden [container-type:size]';
export const portraitPhotoFrame = 'relative aspect-[3/4] w-[min(100cqw,75cqh)] overflow-hidden rounded-lg bg-black';

export function PhotoCaptureDialog({ title, onCancel, busy, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { dialog?.close(); };
  }, []);

  return createPortal(
    <dialog ref={ref} aria-labelledby={titleId} onCancel={event => {
      event.preventDefault();
      if (!busy) onCancel();
    }} className="fixed inset-0 m-auto box-border h-dvh max-h-none w-full max-w-none overflow-hidden border bg-slate-950 p-0 text-white backdrop:bg-black/75 sm:h-[min(94dvh,850px)] sm:max-w-xl sm:rounded-2xl">
      <div className="flex h-full min-h-0 flex-col gap-2 px-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <header className="flex shrink-0 items-center justify-between gap-2">
          <h2 id={titleId} className="min-w-0 truncate text-sm font-bold">{title}</h2>
          <button type="button" aria-label="Close photo popup" data-theme-button="danger" disabled={busy}
            className="h-9 w-9 shrink-0 rounded-lg bg-red-700 text-xl text-white disabled:opacity-50" onClick={onCancel}>×</button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body
  );
}

export function PhotoZoomButtons({ zoom, setZoom }: { zoom: number; setZoom: (value: number) => void }) {
  return <div className="flex items-center rounded-full border border-white/30 text-white">
    <button type="button" aria-label="Zoom out" className="h-10 w-10 disabled:opacity-50" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>−</button>
    <span className="min-w-8 text-center text-xs">{zoom}×</span>
    <button type="button" aria-label="Zoom in" className="h-10 w-10 disabled:opacity-50" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>+</button>
  </div>;
}
