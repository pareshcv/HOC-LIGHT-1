const WIDTH = 1620;
const HEIGHT = 2160;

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
  let quality = 0.96;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length * 0.75 > 1400 * 1024 && quality > 0.9) {
    quality = Math.max(0.9, quality - 0.02);
    dataUrl = canvas.toDataURL('image/jpeg', quality);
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
