const WIDTH = 1800;
const HEIGHT = 2400;

export function frameStagePhoto(source: HTMLVideoElement | HTMLImageElement, zoom = 1) {
  const live = source instanceof HTMLVideoElement;
  const width = live ? source.videoWidth : source.naturalWidth;
  const height = live ? source.videoHeight : source.naturalHeight;
  if (!width || !height) throw new Error('The photo is not ready yet.');
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Unable to prepare photo.');
  // Match the live object-cover preview. Fit imported receipts without clipping text.
  const fit = live ? Math.max(WIDTH / width, HEIGHT / height) * zoom : Math.min(WIDTH / width, HEIGHT / height);
  const w = width * fit;
  const h = height * fit;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = 'contrast(1.03)';
  ctx.drawImage(source, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
  return canvas;
}

export function encodeStagePhoto(canvas: HTMLCanvasElement) {
  let quality = 0.89;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length * 0.75 > 750 * 1024 && quality > 0.77) {
    quality -= 0.04;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }
  const preview = document.createElement('canvas');
  preview.width = 240;
  preview.height = 320;
  preview.getContext('2d')!.drawImage(canvas, 0, 0, 240, 320);
  return { dataUrl, thumbnailDataUrl: preview.toDataURL('image/jpeg', 0.73) };
}
