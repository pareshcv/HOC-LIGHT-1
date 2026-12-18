import React, { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import { photoFrameArea } from '../common/PhotoCaptureDialog';
import { frameStagePhoto, stagePhotoRect } from '../../utils/stagePhoto';

interface Props {
  file: File;
  onConfirm: (frame: HTMLCanvasElement) => void;
  onCancel: () => void;
}

export function StagePhotoCrop({ file, onConfirm, onCancel }: Props) {
  const [url, setUrl] = useState('');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [position, setPosition] = useState({ x: 0.5, y: 0.5 });
  const [error, setError] = useState('');
  const image = useRef<HTMLImageElement>(null);
  const drag = useRef<{ left: number; top: number; x: number; y: number } | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  const rect = stagePhotoRect(size.width || 3, size.height || 4, zoom, position.x, position.y);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const imageRatio = size.width && size.height ? size.width / size.height : 0.75;
  return <>
    <div className={photoFrameArea}>
      <div className="relative overflow-hidden bg-black touch-none"
        style={{ aspectRatio: imageRatio, width: 'min(100cqw, ' + (imageRatio * 100) + 'cqh)' }}
        onPointerDown={e => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { left: e.clientX, top: e.clientY, ...position };
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
        onPointerMove={e => {
          if (!drag.current) return;
          const box = e.currentTarget.getBoundingClientRect();
          const dx = e.clientX - drag.current.left;
          const dy = e.clientY - drag.current.top;
          setPosition({
            x: rect.w > 1 ? clamp(drag.current.x + dx / ((1 - 1 / rect.w) * box.width)) : 0.5,
            y: rect.h > 1 ? clamp(drag.current.y + dy / ((1 - 1 / rect.h) * box.height)) : 0.5
          });
        }}>
        {url && <img ref={image} src={url} draggable={false} alt="Full photo with a 3:4 crop guide" className="pointer-events-none block h-full w-full"
          onLoad={e => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
          onError={() => setError('This photo could not be opened. Choose another image.')} />}
        {!!size.width && <div aria-hidden="true" className="pointer-events-none absolute border-2 border-white shadow-[0_0_0_100vmax_rgba(0,0,0,0.5)]"
          style={{ left: -100 * rect.left / rect.w + '%', top: -100 * rect.top / rect.h + '%', width: 100 / rect.w + '%', height: 100 / rect.h + '%' }}>
          <div className="absolute inset-x-0 top-1/3 border-t border-white/50" />
          <div className="absolute inset-x-0 top-2/3 border-t border-white/50" />
          <div className="absolute inset-y-0 left-1/3 border-l border-white/50" />
          <div className="absolute inset-y-0 left-2/3 border-l border-white/50" />
        </div>}
      </div>
    </div>
    <footer className="shrink-0 space-y-1 px-1 text-center text-xs">
    <div className="flex flex-wrap items-center justify-center gap-2">
      <label className="flex items-center gap-2 text-xs">Crop zoom
        <input type="range" min="1" max="4" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))} />
      </label>
      <button type="button" aria-label="Rotate photo 90 degrees clockwise" title={`Rotate photo (current orientation ${rotation}°)`}
        data-theme-button="secondary" disabled={!size.width} className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-50"
        onClick={() => {
          const source = image.current;
          if (!source || !source.naturalWidth || !source.naturalHeight) return;
          const canvas = document.createElement('canvas');
          canvas.width = source.naturalHeight;
          canvas.height = source.naturalWidth;
          const context = canvas.getContext('2d');
          if (!context) { setError('Could not rotate this photo. Choose another image.'); return; }
          context.translate(canvas.width, 0);
          context.rotate(Math.PI / 2);
          context.drawImage(source, 0, 0);
          setUrl(canvas.toDataURL('image/jpeg', 0.95));
          setRotation(value => (value + 90) % 360);
          setPosition({ x: 0.5, y: 0.5 });
          setZoom(1);
          setError('');
        }}><RotateCw className="h-3.5 w-3.5" /> Rotate 90°</button>
    </div>
    <p className="text-xs">Drag the crop frame to reposition it.</p>
    <button type="button" data-theme-button="primary" className="rounded-lg px-2 py-1.5" disabled={!size.width}
      onClick={() => {
        try { if (image.current) onConfirm(frameStagePhoto(image.current, zoom, position.x, position.y)); }
        catch { setError('Could not prepare this photo. Choose another image.'); }
      }}>Crop &amp; Upload</button>
    <button type="button" data-theme-button="danger" className="ml-2 rounded-lg border bg-red-700 px-2 py-1.5 text-white" onClick={onCancel}>Cancel crop</button>
    {error && <p role="alert" className="text-sm">{error}</p>}
    </footer>
  </>;
}
