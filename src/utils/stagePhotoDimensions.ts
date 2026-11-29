export const STAGE_PHOTO_WIDTH = 1920;
export const STAGE_PHOTO_HEIGHT = 2560;
export const STAGE_PHOTO_ERROR = 'The photo must be a 1920 × 2560 3:4 image under 400 KB. Refresh the app and capture or select the photo again.';

/** Read the dimensions stored in the JPEG frame, before decoding pixel data. */
export function isStagePhotoJpeg(bytes: Uint8Array): boolean {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 ||
      bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return false;
  for (let offset = 2; offset + 3 < bytes.length;) {
    if (bytes[offset++] !== 0xff) return false;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (marker === 0xda || marker === 0xd9) return false;
    const length = bytes[offset] * 256 + bytes[offset + 1];
    if (length < 2 || offset + length > bytes.length) return false;
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      if (length < 8) return false;
      const height = bytes[offset + 3] * 256 + bytes[offset + 4];
      const width = bytes[offset + 5] * 256 + bytes[offset + 6];
      return width === STAGE_PHOTO_WIDTH && height === STAGE_PHOTO_HEIGHT;
    }
    offset += length;
  }
  return false;
}

/** Read 3:4 dimensions from a WebP RIFF container (VP8, VP8L, or VP8X). */
export function isStagePhotoWebp(bytes: Uint8Array): boolean {
  const ascii = (offset: number, value: string) =>
    offset + value.length <= bytes.length &&
    value.split('').every((char, index) => bytes[offset + index] === char.charCodeAt(0));
  if (!ascii(0, 'RIFF') || !ascii(8, 'WEBP')) return false;

  for (let offset = 12; offset + 8 <= bytes.length;) {
    const chunkSize = (bytes[offset + 4] | (bytes[offset + 5] << 8) | (bytes[offset + 6] << 16) | (bytes[offset + 7] << 24)) >>> 0;
    const data = offset + 8;
    if (data + chunkSize > bytes.length) return false;
    if (ascii(offset, 'VP8X') && chunkSize >= 10) {
      const width = 1 + bytes[data + 4] + (bytes[data + 5] << 8) + (bytes[data + 6] << 16);
      const height = 1 + bytes[data + 7] + (bytes[data + 8] << 8) + (bytes[data + 9] << 16);
      return width === STAGE_PHOTO_WIDTH && height === STAGE_PHOTO_HEIGHT;
    }
    if (ascii(offset, 'VP8L') && chunkSize >= 5 && bytes[data] === 0x2f) {
      const width = 1 + bytes[data + 1] + ((bytes[data + 2] & 0x3f) << 8);
      const height = 1 + ((bytes[data + 2] & 0xc0) >> 6) + (bytes[data + 3] << 2) + ((bytes[data + 4] & 0x0f) << 10);
      return width === STAGE_PHOTO_WIDTH && height === STAGE_PHOTO_HEIGHT;
    }
    if (ascii(offset, 'VP8 ') && chunkSize >= 10 &&
      bytes[data + 3] === 0x9d && bytes[data + 4] === 0x01 && bytes[data + 5] === 0x2a) {
      const width = (bytes[data + 6] | (bytes[data + 7] << 8)) & 0x3fff;
      const height = (bytes[data + 8] | (bytes[data + 9] << 8)) & 0x3fff;
      return width === STAGE_PHOTO_WIDTH && height === STAGE_PHOTO_HEIGHT;
    }
    offset += 8 + chunkSize + (chunkSize % 2);
  }
  return false;
}
