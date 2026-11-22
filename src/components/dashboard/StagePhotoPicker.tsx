import React, { useEffect, useRef, useState } from 'react';
import { getStaffAuthHeaders } from '../../utils/privateMedia';
import { encodeStagePhoto, frameStagePhoto } from '../../utils/stagePhoto';

interface Props {
  kind: string;
  multiple?: boolean;
  disabled?: boolean;
  onBusy: (busy: boolean) => void;
  onPhoto: (url: string) => void;
}

export function StagePhotoPicker({ kind, multiple, disabled, onBusy, onPhoto }: Props) {
  const [camera, setCamera] = useState(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    if (!camera) return;
    let cancelled = false;
    let stream: MediaStream | undefined;
    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera unavailable. Open this page over HTTPS or choose Gallery.');
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: 'environment' }, width: { ideal: 2400 }, height: { ideal: 2400 } },
          audio: false
        });
        if (cancelled || !video.current) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
      } catch (err) {
        if (!cancelled) {
          setCamera(false);
          onBusy(false);
          setError(err instanceof Error ? err.message : 'Camera unavailable.');
        }
      }
    }
    void start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [camera]);

  async function save(files?: File[]) {
    if (request.current || (disabled && !camera)) return;
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setSaving(true);
    onBusy(true);
    const prefix = kind === 'Parcel' ? 'parcel' : kind === 'Bilty' ? 'bilty' : 'doc';
    async function upload(canvas: HTMLCanvasElement) {
      const name = prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const response = await fetch('/api/upload', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
        body: JSON.stringify({ ...encodeStagePhoto(canvas), name })
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || 'Photo upload failed.');
      if (!controller.signal.aborted) onPhoto(result.url);
    }
    try {
      if (files) {
        for (const file of files) {
          const url = URL.createObjectURL(file);
          try {
            const img = new Image();
            img.src = url;
            await img.decode();
            if (controller.signal.aborted) return;
            await upload(frameStagePhoto(img));
          } finally {
            URL.revokeObjectURL(url);
          }
        }
      } else if (video.current) {
        await upload(frameStagePhoto(video.current, zoom));
      }
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        onBusy(false);
        setCamera(false);
        setSaving(false);
      }
    }
  }

  const button = 'rounded-lg border px-2 py-2 text-xs font-semibold';
  return <div className="min-w-0 space-y-2">
    {camera && <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline onLoadedData={() => setReady(true)}
        className="absolute inset-0 h-full w-full object-cover" style={{ transform: 'scale(' + zoom + ')' }} />
      <div className="absolute bottom-2 inset-x-0 flex justify-center">
        <div data-camera-zoom className="flex items-center rounded-full bg-black/60 text-white backdrop-blur-sm">
          <button type="button" aria-label="Zoom out" className="px-2 py-1" disabled={zoom <= 1 || saving} onClick={() => setZoom(z => z - 0.5)}>−</button>
          <span className="text-xs">{zoom}×</span>
          <button type="button" aria-label="Zoom in" className="px-2 py-1" disabled={zoom >= 3 || saving} onClick={() => setZoom(z => z + 0.5)}>+</button>
        </div>
      </div>
    </div>}
    <div className="flex flex-wrap gap-1">
      <button type="button" className={button} disabled={(!camera && disabled) || saving || (camera && !ready)} onClick={() => {
        if (camera) void save();
        else { setError(''); setReady(false); setZoom(1); onBusy(true); setCamera(true); }
      }}>{saving ? 'Uploading…' : 'Capture ' + kind + ' Photo'}</button>
      {camera ? <button type="button" className={button} disabled={saving} onClick={() => { setCamera(false); onBusy(false); }}>Close camera</button>
        : <button type="button" className={button} disabled={disabled || saving} onClick={() => gallery.current?.click()}>Gallery</button>}
      <input type="file" ref={gallery} hidden accept="image/*" multiple={multiple} onChange={e => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length) void save(files);
      }} />
    </div>
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
