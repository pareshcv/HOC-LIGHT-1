import sharp from 'sharp';

export const MAX_CATALOGUE_IMAGE_BYTES = 8 * 1024 * 1024;

export interface InspectedCatalogueImage {
  buffer: Buffer;
  format: 'png' | 'webp' | 'jpeg';
  hasTransparency: boolean;
  width: number;
  height: number;
}

/** Accepts only raster formats suitable for printable product cutouts. */
export async function inspectCatalogueImageDataUrl(value: unknown): Promise<InspectedCatalogueImage> {
  if (typeof value !== 'string' || value.length > MAX_CATALOGUE_IMAGE_BYTES * 1.45 + 128) {
    throw new Error('CATALOGUE_IMAGE_TOO_LARGE_OR_INVALID');
  }
  const match = /^data:image\/(png|webp|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) throw new Error('CATALOGUE_IMAGE_FORMAT_UNSUPPORTED');
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > MAX_CATALOGUE_IMAGE_BYTES) throw new Error('CATALOGUE_IMAGE_TOO_LARGE_OR_INVALID');
  const metadata = await sharp(buffer, { limitInputPixels: 50_000_000 }).metadata();
  if (!metadata.width || !metadata.height || metadata.width > 8000 || metadata.height > 8000) {
    throw new Error('CATALOGUE_IMAGE_DIMENSIONS_INVALID');
  }
  if (metadata.format !== 'png' && metadata.format !== 'webp' && metadata.format !== 'jpeg') {
    throw new Error('CATALOGUE_IMAGE_FORMAT_UNSUPPORTED');
  }
  return {
    buffer,
    format: metadata.format,
    hasTransparency: metadata.hasAlpha === true,
    width: metadata.width,
    height: metadata.height
  };
}
