import React, { useEffect, useRef, useState } from 'react';
import { photoFrameArea, portraitPhotoFrame } from '../common/PhotoCaptureDialog';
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
  return <>
    <div className={photoFrameArea}>
    <div className={portraitPhotoFrame + " touch-none"}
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
          x: rect.w > 1 ? clamp(drag.current.x - dx / ((rect.w - 1) * box.width)) : 0.5,
          y: rect.h > 1 ? clamp(drag.current.y - dy / ((rect.h - 1) * box.height)) : 0.5
        });
      }}>
      {url && <img ref={image} src={url} draggable={false} alt="Selected 3:4 crop" className="pointer-events-none absolute"
        style={{ maxWidth: 'none', width: rect.w * 100 + '%', height: rect.h * 100 + '%', left: rect.left * 100 + '%', top: rect.top * 100 + '%' }}
        onLoad={e => setSize({ width: e.currentTarget.naturalWidth, height: e.currentTarget.naturalHeight })}
        onError={() => setError('This photo could not be opened. Choose another image.')} />}
    </div>
    </div>
    <footer className="shrink-0 space-y-1.5 text-center">
    <label className="flex items-center justify-center gap-2 text-xs">Crop zoom
      <input type="range" min="1" max="4" step="0.05" value={zoom} onChange={e => setZoom(Number(e.target.value))} />
    </label>
    <p className="text-xs">Drag the photo to frame it.</p>
    <button type="button" data-theme-button="primary" className="rounded-lg px-3 py-2" disabled={!size.width}
      onClick={() => {
        try { if (image.current) onConfirm(frameStagePhoto(image.current, zoom, position.x, position.y)); }
        catch { setError('Could not prepare this photo. Choose another image.'); }
      }}>Crop &amp; Upload</button>
    <button type="button" data-theme-button="danger" className="ml-2 rounded-lg border bg-red-700 px-3 py-2 text-white" onClick={onCancel}>Cancel crop</button>
    {error && <p role="alert" className="text-sm">{error}</p>}
    </footer>
  </>;
}
