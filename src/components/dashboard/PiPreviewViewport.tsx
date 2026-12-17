import React, { useLayoutEffect, useRef, useState } from 'react';
import { useMobileViewport } from '../../hooks/useMobileViewport';

/** A fitted phone preview keeps the document used for export at its original size. */
export function PiPreviewViewport({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const mobile = useMobileViewport();
  const root = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [size, setSize] = useState({ width: 760, height: 0 });
  const [zoomed, setZoomed] = useState(false);
  useLayoutEffect(() => {
    if (!enabled || !mobile || !root.current || !mirror.current) return;
    const host = root.current;
    const target = mirror.current;
    const source = host.querySelector<HTMLElement>('[data-pi-document-canvas]');
    const media = window.matchMedia('(max-width: 1023px)');
    if (!source) return;
    const update = () => {
      if (!media.matches) return;
      const width = source.offsetWidth;
      const height = source.offsetHeight;
      if (!width || !height) return;
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      const available = host.clientWidth;
      if (available) setScale(Math.min(1, available / width));
      const copy = source.cloneNode(true) as HTMLElement;
      copy.style.width = width + 'px';
      copy.style.transformOrigin = 'top left';
      target.replaceChildren(copy);
    };
    update();
    const resize = new ResizeObserver(update);
    resize.observe(source);
    resize.observe(target);
    const changes = new MutationObserver(update);
    changes.observe(source, { subtree: true, childList: true, characterData: true, attributes: true });
    media.addEventListener('change', update);
    return () => { resize.disconnect(); changes.disconnect(); media.removeEventListener('change', update); target.replaceChildren(); };
  }, [enabled, mobile]);
  if (!enabled || !mobile) return <>{children}</>;
  const displayScale = zoomed ? 1 : scale;
  return <div ref={root} data-pi-preview-viewport>
    {children}
    <div data-pi-mobile-preview>
      <button type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}
        className="mb-1 text-xs font-semibold underline">{zoomed ? 'Fit page' : 'Zoom in'}</button>
      <div className="max-w-full overflow-auto" onClick={() => { if (!zoomed) setZoomed(true); }}>
        <div ref={mirror} aria-label="Proforma invoice preview"
          style={{ width: zoomed ? size.width : '100%', height: size.height * displayScale, overflow: 'hidden' }} />
      </div>
      <style>{`@media (max-width: 1023px) {
        [data-pi-mobile-preview] [aria-label="Proforma invoice preview"] > * { transform: scale(${displayScale}); }
      }`}</style>
    </div>
  </div>;
}
