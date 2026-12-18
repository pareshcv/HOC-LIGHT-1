/**
 * Client-side image preparation for photo and document uploads.
 * Uses high-quality multi-step downscaling and WebP output for dashboard image uploads.
 */
export type ImageUploadPreset = 'photo-3:4' | 'photo-4:3' | 'document';

export interface CompressImageForUploadOptions {
  preset?: ImageUploadPreset;
  /** Longest-edge limit for document/original-ratio images (default 2560). */
  maxDimension?: number;
  /** Optional additional output bounds used by legacy call sites. */
  maxWidth?: number;
  maxHeight?: number;
  /** Absolute encoded-file ceiling. */
  maxBytes?: number;
  /** Sweet-spot lower bound; smaller existing images are preserved. */
  targetMinBytes?: number;
  /** Highest and lowest encoder quality used during the search. */
  maxQuality?: number;
  minQuality?: number;
  /** Maximum linear-resolution reduction for fixed 3:4 operational photos (default 20%). */
  maxResolutionReductionPercent?: number;
  onProgress?: (message: string) => void;
}

export interface ImageUploadResult {
  file: File;
  blob: Blob;
  dataUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
  compressed: boolean;
}

const PHOTO_WIDTH = 1920;
const PHOTO_HEIGHT = 2560;
const PRODUCT_PHOTO_WIDTH = 1600;
const PRODUCT_PHOTO_HEIGHT = 1200;
const DOCUMENT_MAX_DIMENSION = 2560;
const DEFAULT_MAX_BYTES = 400 * 1024;
const DEFAULT_TARGET_MIN_BYTES = 300 * 1024;
const TARGET_PREFERRED_BYTES = 350 * 1024;
const DEFAULT_PHOTO_MAX_RESOLUTION_REDUCTION_PERCENT = 20;
const PHOTO_RESOLUTION_STEP_PERCENT = 10;

function isCanvasSource(value: File | Blob | HTMLCanvasElement): value is HTMLCanvasElement {
  return typeof value === 'object' && value !== null &&
    'getContext' in value && 'toBlob' in value && 'width' in value && 'height' in value;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the image.'));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const image = new Image();
    image.onload = () => { URL.revokeObjectURL(objectUrl); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(objectUrl); reject(new Error('Could not decode this image. Choose another photo.')); };
    image.src = objectUrl;
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) throw new Error('Image encoder returned invalid data.');
  const header = dataUrl.slice(0, comma);
  const mimeType = /^data:([^;,]+)/i.exec(header)?.[1] || 'application/octet-stream';
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

function setHighQualitySmoothing(context: CanvasRenderingContext2D): void {
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
}

/** Progressive half-size draws reduce aliasing before the final resample. */
function renderDownscaled(
  source: HTMLImageElement | HTMLCanvasElement,
  sourceRect: { x: number; y: number; width: number; height: number },
  outputWidth: number,
  outputHeight: number
): HTMLCanvasElement {
  let current: HTMLImageElement | HTMLCanvasElement = source;
  let currentWidth = sourceRect.width;
  let currentHeight = sourceRect.height;
  let sx = sourceRect.x;
  let sy = sourceRect.y;

  while (currentWidth > outputWidth * 2 && currentHeight > outputHeight * 2) {
    const nextWidth = Math.max(outputWidth, Math.floor(currentWidth / 2));
    const nextHeight = Math.max(outputHeight, Math.floor(currentHeight / 2));
    const step = document.createElement('canvas');
    step.width = nextWidth;
    step.height = nextHeight;
    const context = step.getContext('2d');
    if (!context) throw new Error('This browser could not prepare the photo.');
    setHighQualitySmoothing(context);
    context.drawImage(current, sx, sy, currentWidth, currentHeight, 0, 0, nextWidth, nextHeight);
    current = step;
    currentWidth = nextWidth;
    currentHeight = nextHeight;
    sx = 0;
    sy = 0;
  }

  const output = document.createElement('canvas');
  output.width = outputWidth;
  output.height = outputHeight;
  const context = output.getContext('2d');
  if (!context) throw new Error('This browser could not prepare the photo.');
  setHighQualitySmoothing(context);
  context.drawImage(current, sx, sy, currentWidth, currentHeight, 0, 0, outputWidth, outputHeight);
  return output;
}

function getSourceRect(width: number, height: number, preset: ImageUploadPreset) {
  if (preset !== 'photo-3:4' && preset !== 'photo-4:3') return { x: 0, y: 0, width, height };
  const ratio = preset === 'photo-3:4'
    ? PHOTO_WIDTH / PHOTO_HEIGHT
    : PRODUCT_PHOTO_WIDTH / PRODUCT_PHOTO_HEIGHT;
  const sourceRatio = width / height;
  if (sourceRatio > ratio) {
    const cropWidth = height * ratio;
    return { x: (width - cropWidth) / 2, y: 0, width: cropWidth, height };
  }
  const cropHeight = width / ratio;
  return { x: 0, y: (height - cropHeight) / 2, width, height: cropHeight };
}

function getInitialDimensions(
  sourceWidth: number,
  sourceHeight: number,
  crop: { width: number; height: number },
  options: CompressImageForUploadOptions
) {
  if (options.preset === 'photo-3:4') return { width: PHOTO_WIDTH, height: PHOTO_HEIGHT };
  if (options.preset === 'photo-4:3') return { width: PRODUCT_PHOTO_WIDTH, height: PRODUCT_PHOTO_HEIGHT };
  const maxDimension = Math.max(1, Math.min(options.maxDimension ?? DOCUMENT_MAX_DIMENSION, options.maxWidth ?? Infinity, options.maxHeight ?? Infinity));
  const scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight),
    options.maxWidth ? options.maxWidth / sourceWidth : 1,
    options.maxHeight ? options.maxHeight / sourceHeight : 1);
  return { width: Math.max(1, Math.round(crop.width * scale)), height: Math.max(1, Math.round(crop.height * scale)) };
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode this image.')), mimeType, quality);
  });
}

async function encodeAtQuality(canvas: HTMLCanvasElement, quality: number): Promise<{ blob: Blob; mimeType: string }> {
  const webp = await canvasToBlob(canvas, 'image/webp', quality);
  if (webp.type.toLowerCase() !== 'image/webp') throw new Error('This browser cannot export WebP photos. Update the browser and try again.');
  return { blob: webp, mimeType: 'image/webp' };
}

async function findCappedEncoding(
  canvas: HTMLCanvasElement,
  maxBytes: number,
  targetMinBytes: number,
  maxQuality: number,
  minQuality: number
): Promise<{ blob: Blob; mimeType: string } | null> {
  let candidate = await encodeAtQuality(canvas, maxQuality);
  if (candidate.blob.size <= maxBytes) {
    // Keep the best-quality result when it is below the sweet spot. Never degrade
    // a clear small image just to inflate its file size.
    if (candidate.blob.size < targetMinBytes) return candidate;
    return candidate;
  }

  let low = minQuality;
  let high = maxQuality;
  let best: { blob: Blob; mimeType: string } | null = null;
  for (let attempt = 0; attempt < 10; attempt++) {
    const quality = (low + high) / 2;
    candidate = await encodeAtQuality(canvas, quality);
    if (candidate.blob.size <= maxBytes) {
      if (!best || Math.abs(candidate.blob.size - TARGET_PREFERRED_BYTES) < Math.abs(best.blob.size - TARGET_PREFERRED_BYTES)) best = candidate;
      low = quality;
    } else {
      high = quality;
    }
  }

  if (best) return best;
  candidate = await encodeAtQuality(canvas, minQuality);
  return candidate.blob.size <= maxBytes ? candidate : null;
}

function outputFile(input: File | Blob | HTMLCanvasElement, blob: Blob, mimeType: string): File {
  if (!isCanvasSource(input) && input instanceof File && blob === input) return input;
  const originalName = !isCanvasSource(input) && 'name' in input ? input.name : 'upload-photo';
  const baseName = String(originalName).replace(/.[^.]+$/, '') || 'upload-photo';
  const extension = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/jpeg' ? 'jpg' : 'img';
  return new File([blob], baseName + '.' + extension, { type: mimeType, lastModified: Date.now() });
}

function outputDimensions(width: number, height: number): { width: number; height: number } {
  return { width, height };
}

export async function compressImageForUpload(
  input: File | Blob | HTMLCanvasElement,
  options: CompressImageForUploadOptions = {}
): Promise<ImageUploadResult> {
  const preset = options.preset || 'document';
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const targetMinBytes = options.targetMinBytes ?? DEFAULT_TARGET_MIN_BYTES;
  const maxQuality = options.maxQuality ?? 0.86;
  const minQuality = options.minQuality ?? 0.58;

  if (!isCanvasSource(input) && !input.type.startsWith('image/')) {
    const dataUrl = await readBlobAsDataUrl(input);
    const file = input instanceof File ? input : new File([input], 'upload-document', { type: input.type });
    return { file, blob: input, dataUrl, width: 0, height: 0, sizeBytes: input.size, mimeType: input.type, compressed: false };
  }

  const source: HTMLImageElement | HTMLCanvasElement = isCanvasSource(input)
    ? input
    : await loadImage(input);
  const sourceWidth = isCanvasSource(input) ? input.width : (source as HTMLImageElement).naturalWidth || source.width;
  const sourceHeight = isCanvasSource(input) ? input.height : (source as HTMLImageElement).naturalHeight || source.height;
  if (!sourceWidth || !sourceHeight) throw new Error('The selected image has no readable pixels.');

  const crop = getSourceRect(sourceWidth, sourceHeight, preset);
  const initial = getInitialDimensions(sourceWidth, sourceHeight, crop, options);
  const isAlreadyWithinBounds = !isCanvasSource(input) &&
    input.type.toLowerCase() === 'image/webp' &&
    (preset === 'photo-3:4' || preset === 'photo-4:3'
      ? sourceWidth === (preset === 'photo-3:4' ? PHOTO_WIDTH : PRODUCT_PHOTO_WIDTH) && sourceHeight === (preset === 'photo-3:4' ? PHOTO_HEIGHT : PRODUCT_PHOTO_HEIGHT)
      : Math.max(sourceWidth, sourceHeight) <= (options.maxDimension ?? DOCUMENT_MAX_DIMENSION) &&
        (!options.maxWidth || sourceWidth <= options.maxWidth) &&
        (!options.maxHeight || sourceHeight <= options.maxHeight));
  if (!isCanvasSource(input) && isAlreadyWithinBounds && input.size <= maxBytes) {
    const dataUrl = await readBlobAsDataUrl(input);
    const file = outputFile(input, input, input.type);
    return { file, blob: input, dataUrl, width: sourceWidth, height: sourceHeight, sizeBytes: input.size, mimeType: input.type, compressed: false };
  }

  let width = initial.width;
  let height = initial.height;
  const maxPhotoReduction = Math.min(20, Math.max(0,
    options.maxResolutionReductionPercent ?? DEFAULT_PHOTO_MAX_RESOLUTION_REDUCTION_PERCENT));
  const maxAttempts = preset === 'photo-3:4'
    ? Math.ceil(maxPhotoReduction / PHOTO_RESOLUTION_STEP_PERCENT) + 1
    : preset === 'photo-4:3' ? 1
    : 64;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (preset === 'photo-3:4') {
      const reduction = Math.min(attempt * PHOTO_RESOLUTION_STEP_PERCENT, maxPhotoReduction);
      const scale = 1 - reduction / 100;
      width = Math.max(1, Math.round(PHOTO_WIDTH * scale));
      height = Math.max(1, Math.round(PHOTO_HEIGHT * scale));
    }
    const canvas = renderDownscaled(source, crop, width, height);
    options.onProgress?.('Optimizing photo...');
    const encoded = await findCappedEncoding(canvas, maxBytes, targetMinBytes, maxQuality, minQuality);
    if (encoded && encoded.blob.size <= maxBytes) {
      const dataUrl = await readBlobAsDataUrl(encoded.blob);
      return {
        file: outputFile(input, encoded.blob, encoded.mimeType),
        blob: encoded.blob,
        dataUrl,
        width,
        height,
        sizeBytes: encoded.blob.size,
        mimeType: encoded.mimeType,
        compressed: true
      };
    }
    if (preset !== 'photo-3:4') {
      if (width <= 1 && height <= 1) break;
      width = Math.max(1, Math.floor(width * 0.9));
      height = Math.max(1, Math.floor(height * 0.9));
    }
  }
  if (preset === 'photo-3:4') {
    const minimumWidth = Math.round(PHOTO_WIDTH * (1 - maxPhotoReduction / 100));
    const minimumHeight = Math.round(PHOTO_HEIGHT * (1 - maxPhotoReduction / 100));
    throw new Error(`Could not prepare the photo within the 400 KB upload limit after reducing it by up to ${Math.round(maxPhotoReduction)}% (minimum ${minimumWidth} × ${minimumHeight}). Choose another photo or try again.`);
  }
  if (preset === 'photo-4:3') {
    throw new Error(`Could not compress this product photo to 1600 × 1200 within the ${Math.round(maxBytes / 1024)} KB upload limit. Choose a simpler image or try again.`);
  }
  throw new Error('Could not prepare an image within the 400 KB upload limit.');
}

/** Normalizes a data URL through the upload compressor before any server request. */
export async function compressImageDataUrlForUpload(
  dataUrl: string,
  options: CompressImageForUploadOptions = {}
): Promise<ImageUploadResult> {
  const match = /^data:([^;,]+);base64,([a-z0-9+/=]+)$/i.exec(dataUrl);
  if (!match) throw new Error('The upload data must be a base64 data URL.');
  const mimeType = match[1].toLowerCase();
  const blob = dataUrlToBlob(dataUrl);
  const extension = mimeType === 'image/webp' ? 'webp'
    : mimeType === 'image/jpeg' || mimeType === 'image/jpg' ? 'jpg'
      : mimeType === 'image/png' ? 'png'
        : mimeType === 'application/pdf' ? 'pdf' : 'bin';
  const file = new File([blob], 'upload.' + extension, { type: mimeType });
  return compressImageForUpload(file, options);
}

/** Compatibility wrapper for older data-URL upload handlers. */
export interface CompressionOptions {
  preset?: ImageUploadPreset;
  maxDimension?: number;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  targetMaxBytes?: number;
  maxBytes?: number;
}

export async function compressImageFile(
  fileOrBlob: File | Blob,
  options: CompressionOptions = {}
): Promise<{ dataUrl: string; blob: Blob; sizeKb: number; width: number; height: number; sizeBytes: number; mimeType: string }> {
  const result = await compressImageForUpload(fileOrBlob, {
    preset: options.preset || 'document',
    maxDimension: options.maxDimension,
    maxWidth: options.maxWidth,
    maxHeight: options.maxHeight,
    maxQuality: options.quality ?? 0.86,
    maxBytes: options.maxBytes ?? options.targetMaxBytes ?? DEFAULT_MAX_BYTES,
    targetMinBytes: Math.min(options.targetMaxBytes ?? DEFAULT_TARGET_MIN_BYTES, options.maxBytes ?? options.targetMaxBytes ?? DEFAULT_MAX_BYTES)
  });
  return { dataUrl: result.dataUrl, blob: result.blob, sizeKb: Math.round(result.sizeBytes / 1024), width: result.width, height: result.height, sizeBytes: result.sizeBytes, mimeType: result.mimeType };
}

/**
 * Copies an image directly to the system clipboard as a PNG blob.
 * Allows user to paste (Ctrl+V) directly into WhatsApp without text description.
 */
export async function copyImageToClipboard(imageUrl: string): Promise<boolean> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );

    if (!blob) return false;

    if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      return true;
    }
    return false;
  } catch (e) {
    console.warn('Clipboard write image failed:', e);
    return false;
  }
}
