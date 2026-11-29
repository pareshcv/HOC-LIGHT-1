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

export const compressImageFile = async (
  file: File,
  maxWidth = 2560,
  quality = 0.82
): Promise<string> => {
  if (!file.type.startsWith('image/')) {
    throw new Error('Only image files (JPEG, PNG, WebP) are supported.');
  }
  const result = await compressImageForUpload(file, {
    preset: 'document',
    maxDimension: maxWidth,
    maxWidth,
    maxHeight: maxWidth,
    maxQuality: quality
  });
  return result.dataUrl;
};

export const compressMultipleImageFiles = async (
  files: File[],
  options: ImageCompressionOptions = {}
): Promise<string[]> => {
  const maxDimension = options.maxWidth || options.maxHeight || 2560;
  const quality = options.quality || 0.75;
  const results: string[] = [];
  for (const file of files) {
    const result = await compressImageForUpload(file, {
      preset: 'document',
      maxDimension,
      maxWidth: options.maxWidth || maxDimension,
      maxHeight: options.maxHeight || maxDimension,
      maxQuality: quality
    });
    results.push(result.dataUrl);
  }
  return results;
};
