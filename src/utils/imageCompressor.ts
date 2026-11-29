/**
 * Compatibility wrappers for older image upload components.
 * New code should call compressImageForUpload from imageCompression directly.
 */
import { compressImageForUpload } from './imageCompression';

export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read image.'));
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.readAsDataURL(file);
  });
}

export const compressImageFile = async (
  file: File,
  maxWidth = 500,
  quality = 0.82
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (JPEG, PNG, WebP) are supported.');
  }
  try {
    const result = await compressImageForUpload(file, {
      preset: 'document',
      maxDimension: maxWidth,
      maxWidth,
      maxHeight: maxWidth,
      maxQuality: quality
    });
    return result.dataUrl;
  } catch {
    // Keep the old graceful fallback for image formats the browser cannot decode.
    return readAsDataUrl(file);
  }
};

export const compressMultipleImageFiles = async (
  files: File[],
  options: ImageCompressionOptions = {}
): Promise<string[]> => {
  const maxDimension = options.maxWidth || options.maxHeight || 1200;
  const quality = options.quality || 0.75;
  const results: string[] = [];
  for (const file of files) {
    try {
      const result = await compressImageForUpload(file, {
        preset: 'document',
        maxDimension,
        maxWidth: options.maxWidth || maxDimension,
        maxHeight: options.maxHeight || maxDimension,
        maxQuality: quality
      });
      results.push(result.dataUrl);
    } catch (error) {
      console.warn('Failed to compress file:', file.name, error);
      results.push(await readAsDataUrl(file));
    }
  }
  return results;
};
