import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  title: string;
  onCancel: () => void;
  busy?: boolean;
  children: React.ReactNode;
}

export const photoFrameArea = 'grid aspect-[3/4] shrink-0 place-items-center overflow-hidden [container-type:size]';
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
    }} className="fixed inset-0 m-auto box-border w-[min(92vw,27rem,calc(75dvh_-_7.5rem))] max-h-[96dvh] max-w-none overflow-hidden rounded-2xl border border-[var(--theme-surface-border-2,#475569)] bg-[var(--theme-surface-2,#172033)] p-0 text-[var(--theme-surface-text-2,#fff)] shadow-2xl backdrop:bg-black/40 backdrop:backdrop-blur-xl">
      <div className="flex min-h-0 flex-col gap-0.5 pb-1">
        <header className="flex shrink-0 items-center justify-between gap-2 bg-[color-mix(in_srgb,var(--theme-navigation-bg,#172033)_65%,#101827)] px-2 py-1 text-white">
          <h2 id={titleId} className="min-w-0 truncate text-sm font-bold">{title}</h2>
          <button type="button" aria-label="Close photo popup" data-theme-button="danger" disabled={busy}
            className="h-8 w-8 shrink-0 rounded-lg bg-red-700 text-xl text-white disabled:opacity-50" onClick={onCancel}>×</button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body
  );
}

export function PhotoZoomButtons({ zoom, setZoom }: { zoom: number; setZoom: (value: number) => void }) {
  return <div className="flex items-center rounded-full border border-current">
    <button type="button" aria-label="Zoom out" className="h-10 w-10 disabled:opacity-50" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.5)}>−</button>
    <span className="min-w-8 text-center text-xs">{zoom}×</span>
    <button type="button" aria-label="Zoom in" className="h-10 w-10 disabled:opacity-50" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.5)}>+</button>
  </div>;
}
