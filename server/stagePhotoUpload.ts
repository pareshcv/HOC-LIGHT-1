import { isStagePhotoJpeg, isStagePhotoWebp } from '../src/utils/stagePhotoDimensions';

const MAX_STAGE_PHOTO_BYTES = 400 * 1024;

export function isValidStagePhotoUpload(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = /^data:(image\/(?:jpeg|webp));base64,([a-z0-9+/=]+)$/i.exec(value);
  if (!match) return false;
  const mimeType = match[1].toLowerCase();
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_STAGE_PHOTO_BYTES) return false;
  return mimeType === 'image/jpeg' ? isStagePhotoJpeg(bytes) : isStagePhotoWebp(bytes);
}
