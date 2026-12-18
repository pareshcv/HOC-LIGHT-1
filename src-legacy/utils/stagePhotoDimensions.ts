export const STAGE_PHOTO_WIDTH = 1920;
export const STAGE_PHOTO_HEIGHT = 2560;
export const STAGE_PHOTO_MIN_WIDTH = 1536;
export const STAGE_PHOTO_MIN_HEIGHT = 2048;
export const STAGE_PHOTO_ERROR = 'The photo must be a 3:4 JPEG or WebP between 1536 × 2048 and 1920 × 2560 pixels and under 400 KB. Refresh the app and capture or select the photo again.';

export interface StagePhotoDimensions {
  width: number;
  height: number;
}

export function isValidStagePhotoDimensions(width: number, height: number): boolean {
  return Number.isInteger(width) && Number.isInteger(height) &&
    width >= STAGE_PHOTO_MIN_WIDTH && width <= STAGE_PHOTO_WIDTH &&
    height >= STAGE_PHOTO_MIN_HEIGHT && height <= STAGE_PHOTO_HEIGHT &&
    width * STAGE_PHOTO_HEIGHT === height * STAGE_PHOTO_WIDTH;
}

/** Read 3:4 dimensions from a JPEG frame. */
function readJpegDimensions(bytes: Uint8Array): StagePhotoDimensions | null {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
  for (let offset = 2; offset + 3 < bytes.length;) {
    if (bytes[offset++] !== 0xff) return null;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) return null;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8) return null;
      return {
        height: bytes[offset + 3] * 256 + bytes[offset + 4],
        width: bytes[offset + 5] * 256 + bytes[offset + 6]
      };
    }
    offset += length;
  }
  return null;
}

/** Read 3:4 dimensions from a WebP RIFF container (VP8, VP8L, or VP8X). */
function readWebpDimensions(bytes: Uint8Array): StagePhotoDimensions | null {
  const ascii = (offset: number, value: string) =>
    offset + value.length <= bytes.length &&
    value.split('').every((char, index) => bytes[offset + index] === char.charCodeAt(0));
  if (!ascii(0, 'RIFF') || !ascii(8, 'WEBP')) return null;

  for (let offset = 12; offset + 8 <= bytes.length;) {
    const chunkSize = (bytes[offset + 4] | (bytes[offset + 5] << 8) | (bytes[offset + 6] << 16) | (bytes[offset + 7] << 24)) >>> 0;
    const data = offset + 8;
    if (data + chunkSize > bytes.length) return null;
    if (ascii(offset, 'VP8X') && chunkSize >= 10) {
      return {
        width: 1 + bytes[data + 4] + (bytes[data + 5] << 8) + (bytes[data + 6] << 16),
        height: 1 + bytes[data + 7] + (bytes[data + 8] << 8) + (bytes[data + 9] << 16)
      };
    }
    if (ascii(offset, 'VP8L') && chunkSize >= 5 && bytes[data] === 0x2f) {
      return {
        width: 1 + bytes[data + 1] + ((bytes[data + 2] & 0x3f) << 8),
        height: 1 + ((bytes[data + 2] & 0xc0) >> 6) + (bytes[data + 3] << 2) + ((bytes[data + 4] & 0x0f) << 10)
      };
    }
    if (ascii(offset, 'VP8 ') && chunkSize >= 10 &&
      bytes[data + 3] === 0x9d && bytes[data + 4] === 0x01 && bytes[data + 5] === 0x2a) {
      return {
        width: (bytes[data + 6] | (bytes[data + 7] << 8)) & 0x3fff,
        height: (bytes[data + 8] | (bytes[data + 9] << 8)) & 0x3fff
      };
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return null;
}

export function readStagePhotoDimensions(bytes: Uint8Array, mimeType: string): StagePhotoDimensions | null {
  const normalizedMimeType = mimeType.toLowerCase();
  if (normalizedMimeType === 'image/jpeg' || normalizedMimeType === 'image/jpg') return readJpegDimensions(bytes);
  if (normalizedMimeType === 'image/webp') return readWebpDimensions(bytes);
  return null;
}

/** Retain the existing helper names while allowing only 3:4 frames within the 20% downscale band. */
export function isStagePhotoJpeg(bytes: Uint8Array): boolean {
  const dimensions = readJpegDimensions(bytes);
  return Boolean(dimensions && isValidStagePhotoDimensions(dimensions.width, dimensions.height));
}

export function isStagePhotoWebp(bytes: Uint8Array): boolean {
  const dimensions = readWebpDimensions(bytes);
  return Boolean(dimensions && isValidStagePhotoDimensions(dimensions.width, dimensions.height));
}
