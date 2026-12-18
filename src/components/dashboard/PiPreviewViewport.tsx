import React, { useLayoutEffect, useRef, useState } from 'react';
import { useMobileViewport } from '../../hooks/useMobileViewport';

/** Fit a copy of the document while keeping the original available for export. */
export function PiPreviewViewport({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const mobile = useMobileViewport();
  const active = !mobile || enabled;
  const root = useRef<HTMLDivElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [size, setSize] = useState({ width: 760, height: 0 });
  const [zoomed, setZoomed] = useState(false);
  useLayoutEffect(() => {
    if (!active || !root.current || !mirror.current) return;
    const host = root.current;
    const target = mirror.current;
    const source = host.querySelector<HTMLElement>('[data-pi-document-canvas]');
    if (!source) return;
    const update = () => {
      const width = source.offsetWidth;
      const height = source.offsetHeight;
      if (!width || !height) return;
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      const available = host.clientWidth;
      const maxHeight = mobile ? Infinity : Math.min(640, window.innerHeight * .65);
      if (available) setScale(Math.min(1, available / width, maxHeight / height));
      const copy = source.cloneNode(true) as HTMLElement;
      copy.removeAttribute('id');
      copy.querySelectorAll('[id]').forEach(node => node.removeAttribute('id'));
      copy.style.width = width + 'px';
      copy.style.transformOrigin = 'top left';
      target.replaceChildren(copy);
    };
    update();
    const resize = new ResizeObserver(update);
    resize.observe(source);
    resize.observe(host);
    const changes = new MutationObserver(update);
    changes.observe(source, { subtree: true, childList: true, characterData: true, attributes: true });
    window.addEventListener('resize', update);
    return () => { resize.disconnect(); changes.disconnect(); window.removeEventListener('resize', update); target.replaceChildren(); };
  }, [active, mobile]);
  if (!active) return <>{children}</>;
  const displayScale = zoomed ? (mobile ? 1 : 1.5) : scale;
  return <div ref={root} data-pi-preview-viewport data-pi-preview-desktop={!mobile || undefined}>
    {children}
    <div data-pi-mobile-preview>
      <button type="button" aria-pressed={zoomed} onClick={() => setZoomed(value => !value)}
        className="mb-1 text-xs font-semibold underline">{zoomed ? 'Fit page' : 'Zoom in'}</button>
      <div className="max-w-full overflow-auto">
        <div ref={mirror} aria-label="Proforma invoice preview" onClick={() => { if (!zoomed) setZoomed(true); }}
          style={{ width: zoomed ? size.width * displayScale : '100%', height: size.height * displayScale, overflow: 'hidden' }} />
      </div>
      <style>{`[data-pi-preview-viewport] [aria-label="Proforma invoice preview"] > * { transform: scale(${displayScale}); }`}</style>
    </div>
  </div>;
}
