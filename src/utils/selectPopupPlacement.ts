type AnchorRect = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom' | 'width'>;

export function getSelectPopupPlacement(
  rect: AnchorRect,
  viewportWidth: number,
  viewportHeight: number,
  contentWidth: number,
  maxMenuHeight = 320
) {
  const gutter = 8;
  const gap = 4;
  const width = Math.min(Math.max(rect.width, contentWidth, 120), Math.max(0, viewportWidth - 2 * gutter));
  const centeredLeft = (rect.left + rect.right - width) / 2;
  const left = Math.max(gutter, Math.min(centeredLeft, viewportWidth - width - gutter));
  const below = viewportHeight - rect.bottom - gap - gutter;
  const above = rect.top - gap - gutter;
  // Keep the menu below whenever at least one option fits. At the bottom edge,
  // attach it above the trigger when that is the only usable side.
  const openAbove = below < 42 && above > below;
  return {
    left,
    width,
    top: openAbove ? undefined : rect.bottom + gap,
    bottom: openAbove ? viewportHeight - rect.top + gap : undefined,
    maxHeight: Math.max(0, Math.min(maxMenuHeight, openAbove ? above : below)),
    minWidth: 0
  };
}

export function measureSelectPopup(rect: AnchorRect, labels: readonly string[], fontFamily: string, maxMenuHeight?: number) {
  const context = document.createElement('canvas').getContext('2d');
  if (context) context.font = `14px ${fontFamily}`;
  const longest = labels.reduce((width, label) => Math.max(width, context?.measureText(label).width ?? label.length * 8), 0);
  return getSelectPopupPlacement(
    rect, document.documentElement.clientWidth, window.innerHeight, Math.ceil(longest + 48), maxMenuHeight
  );
}
