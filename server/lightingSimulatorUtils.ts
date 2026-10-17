import { isSixteenByNine, LIGHTING_SCENES } from '../src/utils/lightingSimulator';

/** Apply the same scene completeness and 16:9 rules to database rows before
 * publishing and before returning published simulators to the homepage. */
export function hasEightValidSimulatorScenes(sceneRows: any[]): boolean {
  if (!Array.isArray(sceneRows) || sceneRows.length !== LIGHTING_SCENES.length) return false;
  return LIGHTING_SCENES.every(definition => {
    const row = sceneRows.find(scene => Number(scene.scene_number) === definition.sceneNumber);
    return Boolean(row && Number(row.track_on) === Number(definition.trackOn) &&
      Number(row.cob_on) === Number(definition.cobOn) && Number(row.strip_on) === Number(definition.stripOn) &&
      row.image_url && ['image/jpeg', 'image/png', 'image/webp'].includes(String(row.image_mime)) &&
      isSixteenByNine(Number(row.image_width), Number(row.image_height)));
  });
}

export interface ValidatedSceneImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
  width: number;
  height: number;
  buffer: Buffer;
}

const MAX_SCENE_IMAGE_BYTES = 10 * 1024 * 1024;

function readJpegDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;
  const sofMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
  let offset = 2;
  while (offset + 4 < buffer.length) {
    if (buffer[offset] !== 0xff) { offset++; continue; }
    while (offset < buffer.length && buffer[offset] === 0xff) offset++;
    const marker = buffer[offset++];
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (offset + 2 > buffer.length) return null;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > buffer.length) return null;
    if (sofMarkers.has(marker)) {
      if (offset + 7 > buffer.length) return null;
      return { height: buffer.readUInt16BE(offset + 3), width: buffer.readUInt16BE(offset + 5) };
    }
    offset += segmentLength;
    if (marker === 0xda) break;
  }
  return null;
}

function readPngDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24 || buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

function readWebpDimensions(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 30 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  const chunk = buffer.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return {
      width: 1 + buffer[24] + (buffer[25] << 8) + (buffer[26] << 16),
      height: 1 + buffer[27] + (buffer[28] << 8) + (buffer[29] << 16),
    };
  }
  if (chunk === 'VP8L' && buffer[20] === 0x2f) {
    return {
      width: 1 + buffer[21] + ((buffer[22] & 0x3f) << 8),
      height: 1 + (buffer[22] >> 6) + (buffer[23] << 2) + ((buffer[24] & 0x0f) << 10),
    };
  }
  if (chunk === 'VP8 ' && buffer.length >= 30 && buffer[23] === 0x9d && buffer[24] === 0x01 && buffer[25] === 0x2a) {
    return { width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

export function validateSceneImageDataUrl(dataUrl: unknown): ValidatedSceneImage {
  if (typeof dataUrl !== 'string') throw new Error('Choose a JPG, PNG, or WebP image.');
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) throw new Error('Only JPG, PNG, and WebP images are supported.');
  const declaredMime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1] as ValidatedSceneImage['mime'];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_SCENE_IMAGE_BYTES) throw new Error('Image must be between 1 byte and 10 MB.');

  const formats = [
    { mime: 'image/jpeg' as const, dimensions: readJpegDimensions(buffer) },
    { mime: 'image/png' as const, dimensions: readPngDimensions(buffer) },
    { mime: 'image/webp' as const, dimensions: readWebpDimensions(buffer) },
  ];
  const detected = formats.find(format => format.dimensions);
  if (!detected || detected.mime !== declaredMime || !detected.dimensions) throw new Error('The file data does not match its declared image format.');
  const { width, height } = detected.dimensions;
  if (!isSixteenByNine(width, height)) {
    throw new Error(`Scene photos must have a 16:9 landscape ratio; received ${width}×${height}. No minimum resolution is required.`);
  }
  return { mime: detected.mime, width, height, buffer };
}

