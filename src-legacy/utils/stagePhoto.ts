import { compressImageForUpload } from './imageCompression';
import { isStagePhotoJpeg, STAGE_PHOTO_WIDTH as WIDTH, STAGE_PHOTO_HEIGHT as HEIGHT } from './stagePhotoDimensions';

// Destination rectangle in fractions of the 3:4 frame, shared by preview and output.
export function stagePhotoRect(width: number, height: number, zoom: number, x: number, y: number) {
  const scale = Math.max(WIDTH / width, HEIGHT / height) * zoom;
  const w = width * scale / WIDTH;
  const h = height * scale / HEIGHT;
  return { w, h, left: (1 - w) * x, top: (1 - h) * y };
}

export function frameStagePhoto(source: HTMLVideoElement | HTMLImageElement, zoom = 1, x = 0.5, y = 0.5) {
  const live = source instanceof HTMLVideoElement;
  const width = live ? source.videoWidth : source.naturalWidth;
  const height = live ? source.videoHeight : source.naturalHeight;
  if (!width || !height) throw new Error('The photo is not ready yet.');
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to prepare photo.');
  const rect = stagePhotoRect(width, height, zoom, x, y);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'contrast(1.03)';
  ctx.drawImage(source, rect.left * WIDTH, rect.top * HEIGHT, rect.w * WIDTH, rect.h * HEIGHT);
  return canvas;
}

/** Encodes a fixed 3:4 stage frame under the shared 400 KB hard cap. */
export async function encodePhotoJpeg(canvas: HTMLCanvasElement): Promise<string> {
  if (canvas.width !== WIDTH || canvas.height !== HEIGHT) throw new Error('Expected a 1920 × 2560 photo.');
  const result = await compressImageForUpload(canvas, { preset: 'photo-3:4' });
  return result.dataUrl;
}

export async function encodeStagePhoto(canvas: HTMLCanvasElement): Promise<{
  dataUrl: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
}> {
  if (canvas.width !== WIDTH || canvas.height !== HEIGHT) throw new Error('Expected a 1920 × 2560 photo.');
  const result = await compressImageForUpload(canvas, { preset: 'photo-3:4' });
  const preview = document.createElement('canvas');
  preview.width = 240;
  preview.height = 320;
  const context = preview.getContext('2d');
  if (!context) throw new Error('Unable to prepare photo preview.');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(canvas, 0, 0, preview.width, preview.height);
  const thumbnailDataUrl = (await compressImageForUpload(preview, { preset: 'document', maxDimension: 320, maxBytes: 80 * 1024 })).dataUrl;
  return {
    dataUrl: result.dataUrl,
    thumbnailDataUrl,
    width: result.width,
    height: result.height,
    mimeType: result.mimeType,
    sizeBytes: result.sizeBytes
  };
}

/** Preserve original JPEG bytes when possible; pad legacy frames to retain full content. */
export async function prepareStagePhotoDownload(blob: Blob): Promise<Blob> {
  if (isStagePhotoJpeg(new Uint8Array(await blob.arrayBuffer()))) return blob;
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to prepare photo download.');
    const scale = Math.min(WIDTH / image.naturalWidth, HEIGHT / image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.96));
    if (!result) throw new Error('Unable to encode photo download.');
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
