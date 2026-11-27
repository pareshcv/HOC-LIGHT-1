import { isStagePhotoJpeg, STAGE_PHOTO_WIDTH as WIDTH, STAGE_PHOTO_HEIGHT as HEIGHT } from './stagePhotoDimensions';

// Destination rectangle in fractions of the 3:4 frame, shared by preview and JPEG.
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
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'contrast(1.03)';
  ctx.drawImage(source, rect.left * WIDTH, rect.top * HEIGHT, rect.w * WIDTH, rect.h * HEIGHT);
  return canvas;
}

export function encodePhotoJpeg(canvas: HTMLCanvasElement) {
  if (canvas.width !== WIDTH || canvas.height !== HEIGHT) throw new Error('Expected a 1620 × 2160 photo.');
  let quality = 0.92;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  let attempts = 0;
  while (dataUrl.length * 0.75 > 300 * 1024 && quality > 0.4 && attempts < 14) {
    quality = Math.max(0.4, quality - 0.04);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
    attempts++;
  }
  if (dataUrl.length * 0.75 > 400 * 1024) {
    throw new Error('Photo could not be compressed below the 400 KB upload limit.');
  }
  return dataUrl;
}

export function encodeStagePhoto(canvas: HTMLCanvasElement) {
  const dataUrl = encodePhotoJpeg(canvas);
  const preview = document.createElement('canvas');
  preview.width = 240;
  preview.height = 320;
  preview.getContext('2d')!.drawImage(canvas, 0, 0, 240, 320);
  return { dataUrl, thumbnailDataUrl: preview.toDataURL('image/jpeg', 0.73) };
}

/** Preserve original JPEG bytes when possible. Pad legacy frames to retain the full document. */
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
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, (WIDTH - width) / 2, (HEIGHT - height) / 2, width, height);
    const result = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.96));
    if (!result) throw new Error('Unable to encode photo download.');
    return result;
  } finally {
    URL.revokeObjectURL(url);
  }
}
