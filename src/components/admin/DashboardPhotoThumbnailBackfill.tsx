import React, { useRef, useState } from 'react';
import { ImagePlus, LoaderCircle } from 'lucide-react';
import { getStaffAuthHeaders, loadAuthenticatedMedia } from '../../utils/privateMedia';

type PendingImage = { record: string | null; remaining: number };

async function makeThumbnail(source: string): Promise<string> {
  const loaded = await loadAuthenticatedMedia(source);
  try {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.src = loaded.src;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('Could not decode a legacy dashboard image.'));
    });
    const scale = Math.min(1, 320 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the dashboard image thumbnail.');
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL('image/jpeg', 0.74);
  } finally {
    loaded.revoke?.();
  }
}

async function adminJson(url: string, init?: RequestInit) {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders(), ...(init?.headers || {}) }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || payload.message || 'Dashboard photo migration failed.');
  return payload;
}

export const DashboardPhotoThumbnailBackfill: React.FC = () => {
  const [running, setRunning] = useState(false);
  const [processed, setProcessed] = useState(0);
  const [initialTotal, setInitialTotal] = useState(0);
  const [message, setMessage] = useState('');
  const stopRef = useRef(false);

  const start = async () => {
    if (running) {
      stopRef.current = true;
      return;
    }
    setRunning(true);
    stopRef.current = false;
    setProcessed(0);
    setMessage('Scanning dashboard photos…');
    try {
      const first: PendingImage = await adminJson('/api/admin/dashboard-photo-thumbnails/pending');
      setInitialTotal(first.remaining || 0);
      let next = first;
      let completed = 0;
      const total = first.remaining || 0;
      while (next.record && !stopRef.current) {
        const thumbnailDataUrl = await makeThumbnail(next.record);
        const result = await adminJson('/api/admin/dashboard-photo-thumbnails/backfill', {
          method: 'POST',
          body: JSON.stringify({ source: next.record, thumbnailDataUrl })
        });
        completed += 1;
        setProcessed(completed);
        setMessage(`Created thumbnails for ${completed} of ${total} legacy images…`);
        if (!result.remaining) break;
        next = await adminJson('/api/admin/dashboard-photo-thumbnails/pending');
      }
      setMessage(stopRef.current ? 'Migration paused. You can resume it later.' : 'All dashboard photos now have thumbnail derivatives.');
    } catch (error: any) {
      setMessage(error?.message || 'Could not finish the dashboard photo migration.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <section className="rounded-xl border border-sky-200 bg-sky-50 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-sm font-bold text-sky-950"><ImagePlus className="h-4 w-4" /> Dashboard photo thumbnails</h2>
          <p className="mt-1 text-xs text-sky-900">Generate missing thumbnails for existing dashboard photos. Public catalogue images are not included.</p>
          {message && <p role="status" className="mt-2 text-xs font-semibold text-sky-950">{message}</p>}
          {initialTotal > 0 && <p className="mt-1 text-[11px] text-sky-800">Processed {processed} of {initialTotal} images.</p>}
        </div>
        <button type="button" onClick={() => void start()} className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-sky-800 px-3 py-2 text-xs font-bold text-white">
          {running ? <><LoaderCircle className="h-4 w-4 animate-spin" /> Pause migration</> : 'Generate missing thumbnails'}
        </button>
      </div>
    </section>
  );
};
