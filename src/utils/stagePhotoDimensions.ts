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
