import { isStagePhotoJpeg } from '../src/utils/stagePhotoDimensions';

const JPEG_PREFIX = 'data:image/jpeg;base64,';

export function isValidStagePhotoUpload(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(JPEG_PREFIX) &&
    value.length <= JPEG_PREFIX.length + 20 * 1024 * 1024 &&
    isStagePhotoJpeg(Buffer.from(value.slice(JPEG_PREFIX.length), 'base64'));
}
