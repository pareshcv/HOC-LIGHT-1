import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { StagePhotoCrop } from './StagePhotoCrop';
import { getStaffAuthHeaders } from '../../utils/privateMedia';
import { encodeStagePhoto, frameStagePhoto } from '../../utils/stagePhoto';

interface Props {
  kind: string;
  multiple?: boolean;
  previewHost?: HTMLDivElement | null;
  disabled?: boolean;
  onBusy: (busy: boolean) => void;
  onPhoto: (url: string) => void;
}

export function StagePhotoPicker({ kind, multiple, previewHost, disabled, onBusy, onPhoto }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [frozen, setFrozen] = useState<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const ownsBusy = useRef(false);
  function markBusy(value: boolean) {
    ownsBusy.current = value;
    onBusy(value);
  }
  useEffect(() => () => {
    request.current?.abort();
    if (ownsBusy.current) onBusy(false);
  }, [onBusy]);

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
          markBusy(false);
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

  function dismiss() {
    setCamera(false);
    setFiles([]);
    setFrozen(null);
    setError('');
    markBusy(false);
  }

  async function save(frame: HTMLCanvasElement) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setFrozen(frame);
    setCamera(false);
    setError('');
    setSaving(true);
    const prefix = kind === 'Parcel' ? 'parcel' : kind === 'Bilty' ? 'bilty' : 'doc';
    try {
      // Let React paint the captured pixels before JPEG encoding and networking.
      await new Promise(resolve => setTimeout(resolve, 32));
      if (controller.signal.aborted) return;
      const name = prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const response = await fetch('/api/upload', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
        body: JSON.stringify({ ...encodeStagePhoto(frame), name })
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || 'Photo upload failed.');
      if (controller.signal.aborted) return;
      onPhoto(result.url);
      setFrozen(null);
      setFiles(files.slice(1));
      if (files.length <= 1) markBusy(false);
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'Could not upload photo.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) {
        setSaving(false);
      }
    }
  }

  function capture() {
    if (!video.current || !ready || request.current) return;
    video.current.pause();
    try { void save(frameStagePhoto(video.current, zoom)); }
    catch { dismiss(); setError('Could not capture this frame. Open the camera again.'); }
  }

  const button = 'rounded-lg border px-2 py-2 text-xs font-semibold';
  const preview = <div className="w-full space-y-2">
    {frozen ? <div>
      <canvas width={1800} height={2400} aria-label="Captured photo" className="block aspect-[3/4] w-full rounded-xl"
        ref={node => { node?.getContext('2d')?.drawImage(frozen, 0, 0); }} />
      {saving ? <p role="status">Uploading…</p> : <>
        <button type="button" className={button} onClick={() => void save(frozen)}>Retry upload</button>
        <button type="button" className={button} onClick={dismiss}>Cancel</button>
      </>}
    </div> : files.length > 0 ? <StagePhotoCrop key={files.length} file={files[0]} onConfirm={save} onCancel={dismiss} /> : camera && <div className="relative aspect-[3/4] w-full overflow-hidden rounded-xl bg-black">
      <video ref={video} muted playsInline onLoadedData={() => setReady(true)}
        className="absolute inset-0 h-full w-full object-cover" style={{ transform: 'scale(' + zoom + ')' }} />
      <div className="absolute bottom-2 inset-x-0 flex flex-wrap items-center justify-center gap-2">
        <button type="button" data-stage-action="capture" className={button} disabled={!ready} onClick={capture}>
          Capture
        </button>
        <div data-camera-zoom className="flex items-center rounded-full bg-black/60 text-white backdrop-blur-sm">
          <button type="button" aria-label="Zoom out" className="px-2 py-1" disabled={zoom <= 1 || saving} onClick={() => setZoom(z => z - 0.5)}>−</button>
          <span className="text-xs">{zoom}×</span>
          <button type="button" aria-label="Zoom in" className="px-2 py-1" disabled={zoom >= 3 || saving} onClick={() => setZoom(z => z + 0.5)}>+</button>
        </div>
      </div>
    </div>}
    {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap gap-1">
      <button type="button" data-stage-action="capture" className={button}
        disabled={Boolean(frozen) || files.length > 0 || (!camera && disabled) || (camera && !ready)} onClick={() => {
          if (camera) {
            capture();
          } else {
            setError(''); setReady(false); setZoom(1); markBusy(true); setCamera(true);
          }
        }}>{'Capture ' + kind + ' Photo'}</button>
      {camera ? <button type="button" className={button} onClick={dismiss}>Close camera</button>
        : <button type="button" data-stage-action="gallery" className={button} disabled={disabled || saving || files.length > 0 || !!frozen}
            onClick={() => gallery.current?.click()}>Gallery</button>}
      <input type="file" ref={gallery} hidden accept="image/*" multiple={multiple} onChange={e => {
        const selection = Array.from(e.target.files || []);
        e.target.value = '';
        if (selection.length) {
          setFiles(selection); setError(''); markBusy(true);
        }
      }} />
    </div>
    {(camera || frozen || files.length > 0 || error) && (previewHost ? createPortal(preview, previewHost) : preview)}
  </div>;
}
