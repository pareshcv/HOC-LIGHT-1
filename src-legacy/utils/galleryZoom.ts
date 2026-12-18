export const MAX_GALLERY_ZOOM = 6;
type Point = { x: number; y: number };

export const clampGalleryZoom = (scale: number) => Math.max(1, Math.min(MAX_GALLERY_ZOOM, scale));

export function resizeGalleryAtPoint(startPan: Point, startPoint: Point, point: Point, ratio: number): Point {
  return { x: point.x - (startPoint.x - startPan.x) * ratio, y: point.y - (startPoint.y - startPan.y) * ratio };
}
