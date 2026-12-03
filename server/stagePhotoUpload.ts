import { isValidStagePhotoDimensions, readStagePhotoDimensions, type StagePhotoDimensions } from '../src/utils/stagePhotoDimensions';

const MAX_STAGE_PHOTO_BYTES = 400 * 1024;

export function getStagePhotoDimensions(value: unknown): StagePhotoDimensions | null {
  if (typeof value !== 'string') return null;
  const match = /^data:(image\/(?:jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(value);
  if (!match) return null;
  return readStagePhotoDimensions(Buffer.from(match[2], 'base64'), match[1]);
}

export function isValidStagePhotoUpload(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^data:(image\/(?:jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_STAGE_PHOTO_BYTES) return false;
  const dimensions = readStagePhotoDimensions(bytes, match[1]);
  return Boolean(dimensions && isValidStagePhotoDimensions(dimensions.width, dimensions.height));
}
