export type BoxHandle8 = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface BoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Normalized crop box inside [0..1] relative to the current image rectangle. */
export interface NormalizedCropRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export const FULL_NORMALIZED_CROP: NormalizedCropRect = {
  x0: 0,
  y0: 0,
  x1: 1,
  y1: 1,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export interface CanvasBoundsConstraint {
  width: number;
  height: number;
  padding?: number;
}

/**
 * Clamps a BoxRect so all four sides remain strictly inside [padding .. bounds - padding].
 */
export function clampBoxWithinBounds(
  rect: BoxRect,
  boundsWidth: number,
  boundsHeight: number,
  padding: number = 0,
): BoxRect {
  const safePad = Math.max(0, Math.min(padding, Math.floor(Math.min(boundsWidth, boundsHeight) / 4)));
  const availW = Math.max(1, boundsWidth - safePad * 2);
  const availH = Math.max(1, boundsHeight - safePad * 2);
  const width = Math.min(rect.width, availW);
  const height = Math.min(rect.height, availH);
  const x = clamp(rect.x, safePad, Math.max(safePad, boundsWidth - safePad - width));
  const y = clamp(rect.y, safePad, Math.max(safePad, boundsHeight - safePad - height));
  return { x, y, width, height };
}

/**
 * Computes a resized rectangle from an initial BoxRect when dragging any of 8 handles.
 * - Corner handles (`nw`, `ne`, `se`, `sw`) preserve the current aspect ratio and anchor the opposite corner.
 * - Side handles (`n`, `s`, `w`, `e`) resize along the dragged axis only, anchoring the opposite side.
 * - Optional `bounds` keeps all resized edges strictly within the canvas container.
 */
export function resizeRectFromHandle8(
  startRect: BoxRect,
  handle: BoxHandle8,
  dx: number,
  dy: number,
  minSize: number = 24,
  maxWidth: number = 4000,
  maxHeight: number = 4000,
  bounds?: CanvasBoundsConstraint,
): BoxRect {
  const pad = bounds ? Math.max(0, bounds.padding ?? 0) : 0;
  const minBoundX = bounds ? pad : -Infinity;
  const minBoundY = bounds ? pad : -Infinity;
  const maxBoundX = bounds ? bounds.width - pad : Infinity;
  const maxBoundY = bounds ? bounds.height - pad : Infinity;

  const left0 = startRect.x;
  const top0 = startRect.y;
  const right0 = startRect.x + startRect.width;
  const bottom0 = startRect.y + startRect.height;

  // Edge handles resize along a single axis while anchoring the opposite edge.
  if (handle === 'e') {
    const edgeMaxW = Number.isFinite(maxBoundX) ? Math.max(minSize, maxBoundX - left0) : maxWidth;
    const width = clamp(startRect.width + dx, minSize, Math.min(maxWidth, edgeMaxW));
    return { x: left0, y: top0, width, height: startRect.height };
  }
  if (handle === 'w') {
    const edgeMaxW = Number.isFinite(minBoundX) ? Math.max(minSize, right0 - minBoundX) : maxWidth;
    const width = clamp(startRect.width - dx, minSize, Math.min(maxWidth, edgeMaxW));
    return { x: right0 - width, y: top0, width, height: startRect.height };
  }
  if (handle === 's') {
    const edgeMaxH = Number.isFinite(maxBoundY) ? Math.max(minSize, maxBoundY - top0) : maxHeight;
    const height = clamp(startRect.height + dy, minSize, Math.min(maxHeight, edgeMaxH));
    return { x: left0, y: top0, width: startRect.width, height };
  }
  if (handle === 'n') {
    const edgeMaxH = Number.isFinite(minBoundY) ? Math.max(minSize, bottom0 - minBoundY) : maxHeight;
    const height = clamp(startRect.height - dy, minSize, Math.min(maxHeight, edgeMaxH));
    return { x: left0, y: bottom0 - height, width: startRect.width, height };
  }

  // Corner handles keep the active aspect ratio while pinning the opposite corner.
  const aspect = Math.max(0.05, startRect.width / Math.max(1, startRect.height));
  const rawW =
    handle === 'ne' || handle === 'se'
      ? startRect.width + dx
      : startRect.width - dx;
  const rawH =
    handle === 'sw' || handle === 'se'
      ? startRect.height + dy
      : startRect.height - dy;

  const scaleFromW = rawW / Math.max(1, startRect.width);
  const scaleFromH = rawH / Math.max(1, startRect.height);
  const chosenScale =
    Math.abs(scaleFromW - 1) >= Math.abs(scaleFromH - 1) ? scaleFromW : scaleFromH;

  const minScale = Math.max(
    minSize / Math.max(1, startRect.width),
    minSize / Math.max(1, startRect.height),
  );

  let availW = maxWidth;
  let availH = maxHeight;
  if (bounds) {
    availW =
      handle === 'ne' || handle === 'se'
        ? Math.max(minSize, maxBoundX - left0)
        : Math.max(minSize, right0 - minBoundX);
    availH =
      handle === 'sw' || handle === 'se'
        ? Math.max(minSize, maxBoundY - top0)
        : Math.max(minSize, bottom0 - minBoundY);
  }

  const maxScale = Math.min(
    Math.min(maxWidth, availW) / Math.max(1, startRect.width),
    Math.min(maxHeight, availH) / Math.max(1, startRect.height),
  );
  const clampedScale = clamp(chosenScale, minScale, Math.max(minScale, maxScale));

  const nextWidth = startRect.width * clampedScale;
  const nextHeight = nextWidth / aspect;

  const x = handle === 'nw' || handle === 'sw' ? right0 - nextWidth : left0;
  const y = handle === 'nw' || handle === 'ne' ? bottom0 - nextHeight : top0;
  return { x, y, width: nextWidth, height: nextHeight };
}

/**
 * Updates a normalized [0..1] crop selection when dragging any of 8 handles.
 * Edges are freely adjustable along their dragged side(s) and strictly clamped within [0..1].
 */
export function updateCropFromHandle8(
  startCrop: NormalizedCropRect,
  handle: BoxHandle8,
  dxNorm: number,
  dyNorm: number,
  minSpanX: number = 0.08,
  minSpanY: number = 0.08,
): NormalizedCropRect {
  let { x0, y0, x1, y1 } = startCrop;
  const safeMinX = clamp(minSpanX, 0.02, 0.9);
  const safeMinY = clamp(minSpanY, 0.02, 0.9);

  if (handle === 'w' || handle === 'nw' || handle === 'sw') {
    x0 = clamp(startCrop.x0 + dxNorm, 0, startCrop.x1 - safeMinX);
  }
  if (handle === 'e' || handle === 'ne' || handle === 'se') {
    x1 = clamp(startCrop.x1 + dxNorm, startCrop.x0 + safeMinX, 1);
  }
  if (handle === 'n' || handle === 'nw' || handle === 'ne') {
    y0 = clamp(startCrop.y0 + dyNorm, 0, startCrop.y1 - safeMinY);
  }
  if (handle === 's' || handle === 'sw' || handle === 'se') {
    y1 = clamp(startCrop.y1 + dyNorm, startCrop.y0 + safeMinY, 1);
  }

  return { x0, y0, x1, y1 };
}

/**
 * Shifts the entire crop window inside [0..1] without changing its dimensions.
 */
export function panCropRect(
  startCrop: NormalizedCropRect,
  dxNorm: number,
  dyNorm: number,
): NormalizedCropRect {
  const spanX = startCrop.x1 - startCrop.x0;
  const spanY = startCrop.y1 - startCrop.y0;
  const x0 = clamp(startCrop.x0 + dxNorm, 0, 1 - spanX);
  const y0 = clamp(startCrop.y0 + dyNorm, 0, 1 - spanY);
  return {
    x0,
    y0,
    x1: x0 + spanX,
    y1: y0 + spanY,
  };
}

/**
 * Composes a sub-crop (`pending` in [0..1] relative to `applied`) onto an existing crop rect.
 */
export function composeNormalizedCrop(
  applied: NormalizedCropRect,
  pending: NormalizedCropRect,
): NormalizedCropRect {
  const w = applied.x1 - applied.x0;
  const h = applied.y1 - applied.y0;
  return {
    x0: clamp(applied.x0 + pending.x0 * w, 0, 1),
    y0: clamp(applied.y0 + pending.y0 * h, 0, 1),
    x1: clamp(applied.x0 + pending.x1 * w, 0, 1),
    y1: clamp(applied.y0 + pending.y1 * h, 0, 1),
  };
}

/**
 * Returns true if the normalized crop cuts away any edge beyond tiny epsilon noise.
 */
export function hasActiveCropChange(
  crop: NormalizedCropRect,
  epsilon: number = 0.004,
): boolean {
  return (
    crop.x0 > epsilon ||
    crop.y0 > epsilon ||
    crop.x1 < 1 - epsilon ||
    crop.y1 < 1 - epsilon
  );
}
