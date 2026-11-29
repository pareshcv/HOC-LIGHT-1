import { STAGE_PHOTO_ERROR, STAGE_PHOTO_HEIGHT, STAGE_PHOTO_WIDTH } from '../../utils/stagePhotoDimensions';
import React, { useEffect, useRef, useState } from 'react';
import { PhotoCaptureDialog, PhotoZoomButtons, photoFrameArea, portraitPhotoFrame } from '../common/PhotoCaptureDialog';
import { StagePhotoCrop } from './StagePhotoCrop';
import { getStaffAuthHeaders } from '../../utils/privateMedia';
import { encodeStagePhoto, frameStagePhoto } from '../../utils/stagePhoto';

interface Props {
  kind: string;
  multiple?: boolean;
  disabled?: boolean;
  cameraEnabled?: boolean;
  galleryLabel?: string;
  onBusy: (busy: boolean) => void;
  onPhoto: (url: string) => void;
}

export function StagePhotoPicker({ kind, multiple, disabled, cameraEnabled = true, galleryLabel = 'Gallery', onBusy, onPhoto }: Props) {
  const [files, setFiles] = useState<File[]>([]);
  const [frozen, setFrozen] = useState<HTMLCanvasElement | null>(null);
  const [camera, setCamera] = useState(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [saving, setSaving] = useState(false);
  const [savingPhase, setSavingPhase] = useState('');
  const [error, setError] = useState('');
  const video = useRef<HTMLVideoElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const ownsBusy = useRef(false);
  const busyCallback = useRef(onBusy);
  busyCallback.current = onBusy;
  function markBusy(value: boolean) {
    ownsBusy.current = value;
    onBusy(value);
  }
  useEffect(() => () => {
    request.current?.abort();
    if (ownsBusy.current) busyCallback.current(false);
  }, []);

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
          stream?.getTracks().forEach(track => track.stop());
          setReady(false);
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
    setSavingPhase('Optimizing photo...');
    const prefix = kind === 'Parcel' ? 'parcel' : kind === 'Bilty' ? 'bilty' : 'doc';
    try {
      // Let React paint the captured pixels before JPEG encoding and networking.
      await new Promise(resolve => setTimeout(resolve, 32));
      if (controller.signal.aborted) return;
      const name = prefix + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
      const encoded = await encodeStagePhoto(frame);
      if (controller.signal.aborted) return;
      setSavingPhase('Uploading photo...');
      const response = await fetch('/api/upload/stage-photo', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', ...getStaffAuthHeaders() },
        body: JSON.stringify({ ...encoded, name })
      });
      const result = await response.json();
      if (!response.ok || !result.url) throw new Error(result.error || 'Photo upload failed.');
      if (result.width !== STAGE_PHOTO_WIDTH || result.height !== STAGE_PHOTO_HEIGHT) throw new Error(STAGE_PHOTO_ERROR);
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
        setSavingPhase('');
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
  const open = camera || Boolean(frozen) || files.length > 0;
  const preview = <PhotoCaptureDialog title={files.length ? kind + ' photo crop' : kind + ' photo'} onCancel={dismiss} busy={saving}>
    {frozen ? <>
      <div className={photoFrameArea}>
        <canvas width={frozen.width} height={frozen.height} aria-label="Captured photo" className={portraitPhotoFrame}
          ref={node => { node?.getContext('2d')?.drawImage(frozen, 0, 0); }} />
      </div>
      <footer className="flex shrink-0 justify-center gap-2">
        {saving ? <p role="status">{savingPhase || 'Optimizing photo...'}</p> : <button type="button" className={button} onClick={() => void save(frozen)}>Retry upload</button>}
      </footer>
    </> : files.length > 0 ? <StagePhotoCrop key={files.length} file={files[0]} onConfirm={save} onCancel={dismiss} /> : <>
      <div className={photoFrameArea}>
        <div className={portraitPhotoFrame}>
          <video ref={video} muted playsInline onLoadedData={() => setReady(true)}
            className="absolute inset-0 h-full w-full object-cover" style={{ transform: 'scale(' + zoom + ')' }} />
        </div>
      </div>
      <footer className="flex shrink-0 items-center justify-center gap-3">
        <button type="button" data-stage-action="capture" className={button} disabled={!ready} onClick={capture}>Capture</button>
        <PhotoZoomButtons zoom={zoom} setZoom={setZoom} />
      </footer>
    </>}
    {error && <p role="alert" className="shrink-0 text-center text-xs text-red-300">{error}</p>}
  </PhotoCaptureDialog>;
  return <div className="min-w-0 space-y-2">
    <div className="flex flex-wrap gap-1">
      {cameraEnabled && <button type="button" data-stage-action="capture" className={button}
        disabled={disabled || open} onClick={() => {
          setError(''); setReady(false); setZoom(1); markBusy(true); setCamera(true);
        }}>{'Capture ' + kind + ' Photo'}</button>}
      <button type="button" data-stage-action="gallery" className={button} disabled={disabled || open}
        onClick={() => gallery.current?.click()}>{galleryLabel}</button>
      <input type="file" ref={gallery} hidden accept="image/*" multiple={multiple} onChange={e => {
        const selection = Array.from(e.target.files || []);
        e.target.value = '';
        if (selection.length) {
          setFiles(selection); setError(''); markBusy(true);
        }
      }} />
    </div>
    {open ? preview : error && <p role="alert" className="text-xs text-red-700">{error}</p>}
  </div>;
}
