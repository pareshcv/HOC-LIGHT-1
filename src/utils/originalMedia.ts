const MIME_BY_EXTENSION: Record<string, string> = {
  avif: 'image/avif',
  bmp: 'image/bmp',
  gif: 'image/gif',
  heic: 'image/heic',
  heif: 'image/heif',
  ico: 'image/x-icon',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  svg: 'image/svg+xml',
  tif: 'image/tiff',
  tiff: 'image/tiff',
  webp: 'image/webp',
  webm: 'video/webm'
};

/**
 * Reads a Website Settings media file into a Data URL without decoding,
 * resizing, cropping, recompressing, or changing its bytes.
 */
export function readOriginalMediaAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('The selected file could not be read.'));
        return;
      }
      const extension = file.name.split('.').pop()?.toLowerCase() || '';
      const fileMimeType = file.type.toLowerCase();
      const mimeType = fileMimeType && fileMimeType !== 'application/octet-stream'
        ? fileMimeType
        : MIME_BY_EXTENSION[extension];
      if (!mimeType || (!mimeType.startsWith('image/') && mimeType !== 'video/webm')) {
        reject(new Error('Choose a supported image or WebM media file.'));
        return;
      }
      const commaIndex = reader.result.indexOf(',');
      if (commaIndex < 0) {
        reject(new Error('The selected file could not be encoded for upload.'));
        return;
      }
      resolve(`data:${mimeType};base64,${reader.result.slice(commaIndex + 1)}`);
    };
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.readAsDataURL(file);
  });
}


/**
 * Reports whether a raster image contains transparent pixels without changing
 * the original upload. null means this browser could not inspect the media.
 */
export async function hasTransparentPixels(file: File): Promise<boolean | null> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return null;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    const sampleSize = 96;
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.clearRect(0, 0, sampleSize, sampleSize);
    context.drawImage(bitmap, 0, 0, sampleSize, sampleSize);
    const pixels = context.getImageData(0, 0, sampleSize, sampleSize).data;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] < 250) return true;
    }
    return false;
  } catch {
    return null;
  } finally {
    bitmap?.close();
  }
}


/**
 * Reads back a saved image URL and checks its alpha channel. This verifies the
 * served upload rather than only the selected local file.
 */
export async function hasTransparentPixelsAtUrl(url: string): Promise<boolean | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    const blob = await response.blob();
    if (blob.type.startsWith('image/')) return hasTransparentPixels(blob);

    const extension = url.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase() || '';
    const mimeType = MIME_BY_EXTENSION[extension];
    if (!mimeType?.startsWith('image/')) return null;
    return hasTransparentPixels(new File([blob], 'stored-image.' + extension, { type: mimeType }));
  } catch {
    return null;
  }
}
