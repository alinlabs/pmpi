/**
 * Classic Computer Vision document scanner (no AI, zero external WASM downloads).
 * Pipeline:
 *   1. Downscale & Grayscale + 5x5 Gaussian Blur (noise reduction)
 *   2. Canny Edge Detection (Sobel gradients + NMS + hysteresis) + 3x3 morphological close
 *   3. Contour tracing + Convex Hull + Douglas-Peucker (approxPolyDP) -> best 4-point quad
 *      (with adaptive bright-paper region fallback for low-contrast tables/shadows)
 *   4. Corner Ordering (TL, TR, BR, BL)
 *   5. 3x3 Inverse Homography (DLT 8x8 linear solve) + Bilinear Perspective Warp
 */

export interface Point2D {
  x: number;
  y: number;
}

/** Normalized [0..1] quadrilateral corners ordered strictly: topLeft, topRight, bottomRight, bottomLeft. */
export interface NormalizedQuad {
  topLeft: Point2D;
  topRight: Point2D;
  bottomRight: Point2D;
  bottomLeft: Point2D;
}

export interface DocumentQuadDetectionResult {
  /** Whether a confident tilted/framed paper boundary was detected (false = full image frame). */
  detected: boolean;
  /** Detected quadrilateral corners ordered TL -> TR -> BR -> BL in normalized [0..1] coordinates. */
  quad: NormalizedQuad;
  /** Confidence score in [0..1] describing how strongly the quad resembles a framed document page. */
  confidence: number;
  /** Strategy that produced the quad ('edge' | 'paper-mask' | 'full-frame'). */
  method: 'edge' | 'paper-mask' | 'full-frame';
}

export const FULL_NORMALIZED_QUAD: NormalizedQuad = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function dist(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/**
 * Returns true if any corner deviates meaningfully from the full image rectangle.
 */
export function hasActivePerspectiveWarp(
  quad: NormalizedQuad,
  tolerance: number = 0.006,
): boolean {
  return (
    Math.hypot(quad.topLeft.x - 0, quad.topLeft.y - 0) > tolerance ||
    Math.hypot(quad.topRight.x - 1, quad.topRight.y - 0) > tolerance ||
    Math.hypot(quad.bottomRight.x - 1, quad.bottomRight.y - 1) > tolerance ||
    Math.hypot(quad.bottomLeft.x - 0, quad.bottomLeft.y - 1) > tolerance
  );
}

/**
 * Clamps all quad corner coordinates into [0..1].
 */
export function clampNormalizedQuad(quad: NormalizedQuad): NormalizedQuad {
  return {
    topLeft: { x: clamp(quad.topLeft.x, 0, 1), y: clamp(quad.topLeft.y, 0, 1) },
    topRight: { x: clamp(quad.topRight.x, 0, 1), y: clamp(quad.topRight.y, 0, 1) },
    bottomRight: {
      x: clamp(quad.bottomRight.x, 0, 1),
      y: clamp(quad.bottomRight.y, 0, 1),
    },
    bottomLeft: {
      x: clamp(quad.bottomLeft.x, 0, 1),
      y: clamp(quad.bottomLeft.y, 0, 1),
    },
  };
}

export function quadToArray(quad: NormalizedQuad): [Point2D, Point2D, Point2D, Point2D] {
  return [quad.topLeft, quad.topRight, quad.bottomRight, quad.bottomLeft];
}

/**
 * Computes signed area via shoelace formula (positive for CW in screen coords where +Y is down).
 */
export function polygonSignedArea(points: readonly Point2D[]): number {
  const n = points.length;
  if (n < 3) return 0;
  let sum = 0;
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

export function polygonArea(points: readonly Point2D[]): number {
  return Math.abs(polygonSignedArea(points));
}

function polygonPerimeter(points: readonly Point2D[]): number {
  const n = points.length;
  let total = 0;
  for (let i = 0; i < n; i += 1) {
    total += dist(points[i], points[(i + 1) % n]);
  }
  return total;
}

/**
 * Orders 4 arbitrary corner points strictly as: topLeft, topRight, bottomRight, bottomLeft.
 * Works robustly for rotated and tilted quadrilaterals in screen space (+Y downward).
 */
export function orderQuadCorners(points: readonly Point2D[]): NormalizedQuad {
  if (points.length !== 4) {
    return { ...FULL_NORMALIZED_QUAD };
  }

  // Sort by polar angle around centroid first to guarantee a non-self-intersecting cycle
  const cx = (points[0].x + points[1].x + points[2].x + points[3].x) / 4;
  const cy = (points[0].y + points[1].y + points[2].y + points[3].y) / 4;

  const sorted = [...points].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );

  // In screen space (+Y down), ascending atan2 goes: TL -> TR -> BR -> BL (CW).
  // Rotate the cycle so index 0 is the corner closest to the top-left (smallest x + y).
  let tlIndex = 0;
  let minSum = Infinity;
  for (let i = 0; i < 4; i += 1) {
    const s = sorted[i].x + sorted[i].y;
    if (s < minSum) {
      minSum = s;
      tlIndex = i;
    }
  }

  const ordered = [
    sorted[tlIndex],
    sorted[(tlIndex + 1) % 4],
    sorted[(tlIndex + 2) % 4],
    sorted[(tlIndex + 3) % 4],
  ];

  // Ensure clockwise orientation in screen coordinates (+Y down)
  if (polygonSignedArea(ordered) < 0) {
    const tmp = ordered[1];
    ordered[1] = ordered[3];
    ordered[3] = tmp;
  }

  return {
    topLeft: { x: ordered[0].x, y: ordered[0].y },
    topRight: { x: ordered[1].x, y: ordered[1].y },
    bottomRight: { x: ordered[2].x, y: ordered[2].y },
    bottomLeft: { x: ordered[3].x, y: ordered[3].y },
  };
}

/**
 * Checks whether a 4-point polygon in screen coords is strictly convex.
 */
export function isConvexQuad(quad: NormalizedQuad): boolean {
  const pts = quadToArray(quad);
  let sign = 0;
  for (let i = 0; i < 4; i += 1) {
    const a = pts[i];
    const b = pts[(i + 1) % 4];
    const c = pts[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    const curSign = cross > 0 ? 1 : -1;
    if (sign === 0) sign = curSign;
    else if (sign !== curSign) return false;
  }
  return true;
}

/**
 * Computes minimum and maximum interior angles (in degrees) of a quadrilateral.
 */
function quadAngleRangeDeg(quad: NormalizedQuad): { minDeg: number; maxDeg: number } {
  const pts = quadToArray(quad);
  let minDeg = 180;
  let maxDeg = 0;
  for (let i = 0; i < 4; i += 1) {
    const prev = pts[(i + 3) % 4];
    const cur = pts[i];
    const next = pts[(i + 1) % 4];
    const v1x = prev.x - cur.x;
    const v1y = prev.y - cur.y;
    const v2x = next.x - cur.x;
    const v2y = next.y - cur.y;
    const m1 = Math.hypot(v1x, v1y);
    const m2 = Math.hypot(v2x, v2y);
    if (m1 < 1e-6 || m2 < 1e-6) {
      return { minDeg: 0, maxDeg: 180 };
    }
    const cosVal = clamp((v1x * v2x + v1y * v2y) / (m1 * m2), -1, 1);
    const deg = (Math.acos(cosVal) * 180) / Math.PI;
    if (deg < minDeg) minDeg = deg;
    if (deg > maxDeg) maxDeg = deg;
  }
  return { minDeg, maxDeg };
}

/**
 * Computes natural rectified output dimensions based on actual opposite edge lengths
 * of the quadrilateral in source pixels (never hardcoded 500x700).
 */
export function computeNaturalQuadOutputSize(
  sourceWidth: number,
  sourceHeight: number,
  quad: NormalizedQuad,
  maxSidePx: number = 1400,
): { width: number; height: number } {
  const safeW = Math.max(1, sourceWidth);
  const safeH = Math.max(1, sourceHeight);
  const tl = { x: quad.topLeft.x * safeW, y: quad.topLeft.y * safeH };
  const tr = { x: quad.topRight.x * safeW, y: quad.topRight.y * safeH };
  const br = { x: quad.bottomRight.x * safeW, y: quad.bottomRight.y * safeH };
  const bl = { x: quad.bottomLeft.x * safeW, y: quad.bottomLeft.y * safeH };

  const widthTop = dist(tl, tr);
  const widthBottom = dist(bl, br);
  const heightLeft = dist(tl, bl);
  const heightRight = dist(tr, br);

  // Use max opposite side to preserve fine text clarity without crushing narrow side
  const rawW = Math.max(32, Math.max(widthTop, widthBottom));
  const rawH = Math.max(32, Math.max(heightLeft, heightRight));
  const longest = Math.max(rawW, rawH);
  const safeMax = Math.max(32, Math.round(maxSidePx));
  const scale = longest > safeMax ? safeMax / longest : 1;

  return {
    width: Math.max(16, Math.round(rawW * scale)),
    height: Math.max(16, Math.round(rawH * scale)),
  };
}

/**
 * Solves an N x N linear system Ax = b via Gaussian elimination with partial pivoting.
 * Returns null if the system is singular or numerically unstable.
 */
function solveLinearSystem(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const A = matrix.map((row, idx) => [...row, rhs[idx]]);

  for (let col = 0; col < n; col += 1) {
    let pivotRow = col;
    let maxAbs = Math.abs(A[col][col]);
    for (let row = col + 1; row < n; row += 1) {
      const val = Math.abs(A[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }
    if (maxAbs < 1e-10) {
      return null;
    }
    if (pivotRow !== col) {
      const tmp = A[col];
      A[col] = A[pivotRow];
      A[pivotRow] = tmp;
    }

    const pivot = A[col][col];
    for (let j = col; j <= n; j += 1) {
      A[col][j] /= pivot;
    }

    for (let row = 0; row < n; row += 1) {
      if (row === col) continue;
      const factor = A[row][col];
      if (factor === 0) continue;
      for (let j = col; j <= n; j += 1) {
        A[row][j] -= factor * A[col][j];
      }
    }
  }

  return A.map((row) => row[n]);
}

/**
 * Computes the 3x3 homography matrix mapping 4 source points -> 4 destination points:
 *   x' = (h0*x + h1*y + h2) / (h6*x + h7*y + 1)
 *   y' = (h3*x + h4*y + h5) / (h6*x + h7*y + 1)
 * Returned as flat 9-element tuple [h0..h7, 1].
 */
export function computeHomographyMatrix(
  src: readonly [Point2D, Point2D, Point2D, Point2D],
  dst: readonly [Point2D, Point2D, Point2D, Point2D],
): number[] | null {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i += 1) {
    const sx = src[i].x;
    const sy = src[i].y;
    const dx = dst[i].x;
    const dy = dst[i].y;

    A.push([sx, sy, 1, 0, 0, 0, -dx * sx, -dx * sy]);
    b.push(dx);
    A.push([0, 0, 0, sx, sy, 1, -dy * sx, -dy * sy]);
    b.push(dy);
  }

  const solved = solveLinearSystem(A, b);
  if (!solved) return null;
  return [...solved, 1];
}

/**
 * Applies a 3x3 inverse perspective warp (bilinear interpolation) over an opaque RGBA buffer.
 * Any pixel mapping outside source bounds falls back to solid opaque white (#FFFFFF).
 */
export function warpPerspectiveRgba(params: {
  sourceRgba: Uint8ClampedArray;
  sourceWidth: number;
  sourceHeight: number;
  quad: NormalizedQuad;
  outWidth: number;
  outHeight: number;
}): Uint8ClampedArray {
  const { sourceRgba, sourceWidth, sourceHeight, quad, outWidth, outHeight } = params;
  const dstW = Math.max(1, Math.round(outWidth));
  const dstH = Math.max(1, Math.round(outHeight));
  const out = new Uint8ClampedArray(dstW * dstH * 4);

  const clamped = clampNormalizedQuad(quad);
  const srcCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: clamped.topLeft.x * (sourceWidth - 1), y: clamped.topLeft.y * (sourceHeight - 1) },
    { x: clamped.topRight.x * (sourceWidth - 1), y: clamped.topRight.y * (sourceHeight - 1) },
    {
      x: clamped.bottomRight.x * (sourceWidth - 1),
      y: clamped.bottomRight.y * (sourceHeight - 1),
    },
    {
      x: clamped.bottomLeft.x * (sourceWidth - 1),
      y: clamped.bottomLeft.y * (sourceHeight - 1),
    },
  ];
  const dstCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: dstW - 1, y: 0 },
    { x: dstW - 1, y: dstH - 1 },
    { x: 0, y: dstH - 1 },
  ];

  // Inverse homography maps destination pixel (dx, dy) -> source pixel (sx, sy)
  const invH = computeHomographyMatrix(dstCorners, srcCorners);
  if (!invH) {
    // Graceful fallback: fill solid white
    out.fill(255);
    return out;
  }

  const h0 = invH[0];
  const h1 = invH[1];
  const h2 = invH[2];
  const h3 = invH[3];
  const h4 = invH[4];
  const h5 = invH[5];
  const h6 = invH[6];
  const h7 = invH[7];
  const maxX = sourceWidth - 1;
  const maxY = sourceHeight - 1;

  for (let y = 0; y < dstH; y += 1) {
    const rowBaseX = h1 * y + h2;
    const rowBaseY = h4 * y + h5;
    const rowBaseW = h7 * y + 1;
    let outIdx = y * dstW * 4;

    for (let x = 0; x < dstW; x += 1) {
      const w = h6 * x + rowBaseW;
      const sx = (h0 * x + rowBaseX) / w;
      const sy = (h3 * x + rowBaseY) / w;

      if (sx < 0 || sy < 0 || sx > maxX || sy > maxY || !Number.isFinite(sx) || !Number.isFinite(sy)) {
        out[outIdx] = 255;
        out[outIdx + 1] = 255;
        out[outIdx + 2] = 255;
        out[outIdx + 3] = 255;
        outIdx += 4;
        continue;
      }

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = Math.min(maxX, x0 + 1);
      const y1 = Math.min(maxY, y0 + 1);
      const fx = sx - x0;
      const fy = sy - y0;
      const invFx = 1 - fx;
      const invFy = 1 - fy;

      const w00 = invFx * invFy;
      const w10 = fx * invFy;
      const w01 = invFx * fy;
      const w11 = fx * fy;

      const i00 = (y0 * sourceWidth + x0) * 4;
      const i10 = (y0 * sourceWidth + x1) * 4;
      const i01 = (y1 * sourceWidth + x0) * 4;
      const i11 = (y1 * sourceWidth + x1) * 4;

      const r =
        sourceRgba[i00] * w00 +
        sourceRgba[i10] * w10 +
        sourceRgba[i01] * w01 +
        sourceRgba[i11] * w11;
      const g =
        sourceRgba[i00 + 1] * w00 +
        sourceRgba[i10 + 1] * w10 +
        sourceRgba[i01 + 1] * w01 +
        sourceRgba[i11 + 1] * w11;
      const b =
        sourceRgba[i00 + 2] * w00 +
        sourceRgba[i10 + 2] * w10 +
        sourceRgba[i01 + 2] * w01 +
        sourceRgba[i11 + 2] * w11;

      out[outIdx] = clamp(Math.round(r), 0, 255);
      out[outIdx + 1] = clamp(Math.round(g), 0, 255);
      out[outIdx + 2] = clamp(Math.round(b), 0, 255);
      out[outIdx + 3] = 255;
      outIdx += 4;
    }
  }

  return out;
}

/* -------------------------------------------------------------------------- */
/*  Pre-processing, Canny Edge Detection, Contours, Convex Hull & approxPolyDP */
/* -------------------------------------------------------------------------- */

function downsampleGrayscale(
  rgba: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  maxSide: number,
): { gray: Float32Array; width: number; height: number } {
  const longest = Math.max(srcW, srcH);
  const scale = longest > maxSide ? maxSide / longest : 1;
  const width = Math.max(24, Math.round(srcW * scale));
  const height = Math.max(24, Math.round(srcH * scale));
  const gray = new Float32Array(width * height);

  const xRatio = srcW / width;
  const yRatio = srcH / height;

  for (let y = 0; y < height; y += 1) {
    const sy0 = Math.floor(y * yRatio);
    const sy1 = Math.min(srcH, Math.max(sy0 + 1, Math.floor((y + 1) * yRatio)));
    for (let x = 0; x < width; x += 1) {
      const sx0 = Math.floor(x * xRatio);
      const sx1 = Math.min(srcW, Math.max(sx0 + 1, Math.floor((x + 1) * xRatio)));
      let sum = 0;
      let count = 0;
      for (let sy = sy0; sy < sy1; sy += 1) {
        const row = sy * srcW * 4;
        for (let sx = sx0; sx < sx1; sx += 1) {
          const idx = row + sx * 4;
          const a = (rgba[idx + 3] ?? 255) / 255;
          const r = rgba[idx] * a + 255 * (1 - a);
          const g = rgba[idx + 1] * a + 255 * (1 - a);
          const b = rgba[idx + 2] * a + 255 * (1 - a);
          sum += 0.299 * r + 0.587 * g + 0.114 * b;
          count += 1;
        }
      }
      gray[y * width + x] = count > 0 ? sum / count : 255;
    }
  }

  return { gray, width, height };
}

/** Separable 5-tap Gaussian blur [1, 4, 6, 4, 1] / 16 to suppress paper texture noise. */
function gaussianBlur5x5(src: Float32Array, width: number, height: number): Float32Array {
  const temp = new Float32Array(width * height);
  const out = new Float32Array(width * height);

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const xm2 = Math.max(0, x - 2);
      const xm1 = Math.max(0, x - 1);
      const xp1 = Math.min(width - 1, x + 1);
      const xp2 = Math.min(width - 1, x + 2);
      temp[row + x] =
        (src[row + xm2] +
          4 * src[row + xm1] +
          6 * src[row + x] +
          4 * src[row + xp1] +
          src[row + xp2]) *
        0.0625;
    }
  }

  for (let y = 0; y < height; y += 1) {
    const ym2 = Math.max(0, y - 2) * width;
    const ym1 = Math.max(0, y - 1) * width;
    const y0 = y * width;
    const yp1 = Math.min(height - 1, y + 1) * width;
    const yp2 = Math.min(height - 1, y + 2) * width;
    for (let x = 0; x < width; x += 1) {
      out[y0 + x] =
        (temp[ym2 + x] +
          4 * temp[ym1 + x] +
          6 * temp[y0 + x] +
          4 * temp[yp1 + x] +
          temp[yp2 + x]) *
        0.0625;
    }
  }

  return out;
}

function computeSobelAndCannyEdges(
  blurred: Float32Array,
  width: number,
  height: number,
): { edges: Uint8Array; mag: Float32Array } {
  const size = width * height;
  const mag = new Float32Array(size);
  const dir = new Uint8Array(size);

  let sumMag = 0;
  let nonZeroCount = 0;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const nw = blurred[i - width - 1];
      const n = blurred[i - width];
      const ne = blurred[i - width + 1];
      const w = blurred[i - 1];
      const e = blurred[i + 1];
      const sw = blurred[i + width - 1];
      const s = blurred[i + width];
      const se = blurred[i + width + 1];

      const gx = -nw + ne - 2 * w + 2 * e - sw + se;
      const gy = -nw - 2 * n - ne + sw + 2 * s + se;
      const m = Math.hypot(gx, gy);
      mag[i] = m;
      if (m > 4) {
        sumMag += m;
        nonZeroCount += 1;
      }

      // Quantize edge gradient angle into 4 sectors (0, 45, 90, 135 deg)
      let angle = (Math.atan2(gy, gx) * 180) / Math.PI;
      if (angle < 0) angle += 180;
      if (angle < 22.5 || angle >= 157.5) dir[i] = 0;
      else if (angle < 67.5) dir[i] = 1;
      else if (angle < 112.5) dir[i] = 2;
      else dir[i] = 3;
    }
  }

  // Non-maximum suppression
  const nms = new Float32Array(size);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const m = mag[i];
      if (m <= 1) continue;
      let m1 = 0;
      let m2 = 0;
      switch (dir[i]) {
        case 0:
          m1 = mag[i - 1];
          m2 = mag[i + 1];
          break;
        case 1:
          m1 = mag[i - width + 1];
          m2 = mag[i + width - 1];
          break;
        case 2:
          m1 = mag[i - width];
          m2 = mag[i + width];
          break;
        default:
          m1 = mag[i - width - 1];
          m2 = mag[i + width + 1];
          break;
      }
      if (m >= m1 && m >= m2) {
        nms[i] = m;
      }
    }
  }

  // Adaptive dual thresholds based on gradient distribution
  const meanGrad = nonZeroCount > 0 ? sumMag / nonZeroCount : 24;
  const highThresh = clamp(meanGrad * 1.15, 22, 110);
  const lowThresh = highThresh * 0.42;

  const edges = new Uint8Array(size);
  const stack: number[] = [];

  for (let i = 0; i < size; i += 1) {
    if (nms[i] >= highThresh) {
      edges[i] = 2; // strong edge
      stack.push(i);
    } else if (nms[i] >= lowThresh) {
      edges[i] = 1; // weak edge
    }
  }

  // Hysteresis connectivity
  while (stack.length > 0) {
    const idx = stack.pop()!;
    const y = Math.floor(idx / width);
    const x = idx - y * width;
    for (let dy = -1; dy <= 1; dy += 1) {
      const ny = y + dy;
      if (ny <= 0 || ny >= height - 1) continue;
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        if (nx <= 0 || nx >= width - 1) continue;
        const ni = ny * width + nx;
        if (edges[ni] === 1) {
          edges[ni] = 2;
          stack.push(ni);
        }
      }
    }
  }

  for (let i = 0; i < size; i += 1) {
    edges[i] = edges[i] === 2 ? 1 : 0;
  }

  return { edges, mag };
}

function dilateBinary3x3(src: Uint8Array, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      if (
        src[i] ||
        src[i - 1] ||
        src[i + 1] ||
        src[i - width] ||
        src[i + width] ||
        src[i - width - 1] ||
        src[i - width + 1] ||
        src[i + width - 1] ||
        src[i + width + 1]
      ) {
        out[i] = 1;
      }
    }
  }
  return out;
}

/** Andrew's monotone chain convex hull (returns CCW points without closing duplicate). */
function computeConvexHull(points: readonly Point2D[]): Point2D[] {
  if (points.length <= 3) return [...points];
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point2D[] = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function pointToSegmentDist(p: Point2D, a: Point2D, b: Point2D): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-8) return dist(p, a);
  const t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq, 0, 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function douglasPeuckerOpen(pts: readonly Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 2) return [...pts];
  let maxDist = -1;
  let splitIdx = 0;
  const first = pts[0];
  const last = pts[pts.length - 1];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const d = pointToSegmentDist(pts[i], first, last);
    if (d > maxDist) {
      maxDist = d;
      splitIdx = i;
    }
  }
  if (maxDist > epsilon) {
    const left = douglasPeuckerOpen(pts.slice(0, splitIdx + 1), epsilon);
    const right = douglasPeuckerOpen(pts.slice(splitIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [first, last];
}

/** Closed-polygon Douglas-Peucker (approxPolyDP). */
function approxPolyDPClosed(points: readonly Point2D[], epsilon: number): Point2D[] {
  if (points.length <= 4) return [...points];
  // Find two farthest points to cut the closed ring cleanly
  let aIdx = 0;
  let maxD = -1;
  for (let i = 1; i < points.length; i += 1) {
    const d = dist(points[0], points[i]);
    if (d > maxD) {
      maxD = d;
      aIdx = i;
    }
  }
  const ring = [...points.slice(aIdx), ...points.slice(0, aIdx)];
  let bIdx = Math.floor(ring.length / 2);
  maxD = -1;
  for (let i = 1; i < ring.length; i += 1) {
    const d = dist(ring[0], ring[i]);
    if (d > maxD) {
      maxD = d;
      bIdx = i;
    }
  }
  const part1 = douglasPeuckerOpen(ring.slice(0, bIdx + 1), epsilon);
  const part2 = douglasPeuckerOpen([...ring.slice(bIdx), ring[0]], epsilon);
  return [...part1.slice(0, -1), ...part2.slice(0, -1)];
}

/**
 * Reduces a convex hull directly to its maximum-area 4-point quadrilateral
 * (fallback when approxPolyDP returns 5..8 vertices due to slightly rounded paper corners).
 */
function reduceHullToBestQuad(hull: readonly Point2D[]): Point2D[] | null {
  if (hull.length < 4) return null;
  if (hull.length === 4) return [...hull];
  // First simplify moderately to at most 14 vertices to keep O(n^4) tiny
  let pts = [...hull];
  const perim = polygonPerimeter(pts);
  for (const frac of [0.008, 0.015, 0.025, 0.04, 0.06]) {
    if (pts.length <= 14) break;
    pts = approxPolyDPClosed(hull, perim * frac);
  }
  if (pts.length < 4) return null;
  if (pts.length === 4) return pts;
  if (pts.length > 16) return null;

  let bestArea = -1;
  let bestQuad: Point2D[] | null = null;
  const n = pts.length;
  for (let i = 0; i < n - 3; i += 1) {
    for (let j = i + 1; j < n - 2; j += 1) {
      for (let k = j + 1; k < n - 1; k += 1) {
        for (let l = k + 1; l < n; l += 1) {
          const cand = [pts[i], pts[j], pts[k], pts[l]];
          const a = polygonArea(cand);
          if (a > bestArea) {
            bestArea = a;
            bestQuad = cand;
          }
        }
      }
    }
  }
  return bestQuad;
}

/** Extracts connected component boundary points from a binary mask using BFS. */
function findLargestComponentHull(
  mask: Uint8Array,
  width: number,
  height: number,
  minAreaRatio: number,
): { hull: Point2D[]; areaRatio: number } | null {
  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  let bestHull: Point2D[] | null = null;
  let bestArea = 0;

  for (let start = 0; start < total; start += 1) {
    if (!mask[start] || visited[start]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    let count = 0;
    const boundaryPts: Point2D[] = [];

    while (head < tail) {
      const idx = queue[head++];
      count += 1;
      const y = Math.floor(idx / width);
      const x = idx - y * width;

      let isBoundary = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      const nIndices = [
        x > 0 ? idx - 1 : -1,
        x < width - 1 ? idx + 1 : -1,
        y > 0 ? idx - width : -1,
        y < height - 1 ? idx + width : -1,
      ];
      for (let k = 0; k < 4; k += 1) {
        const ni = nIndices[k];
        if (ni < 0) continue;
        if (!mask[ni]) {
          isBoundary = true;
        } else if (!visited[ni]) {
          visited[ni] = 1;
          queue[tail++] = ni;
        }
      }
      if (isBoundary) {
        boundaryPts.push({ x, y });
      }
    }

    if (count < total * minAreaRatio * 0.5 || boundaryPts.length < 12) continue;
    const hull = computeConvexHull(boundaryPts);
    const hArea = polygonArea(hull);
    if (hArea > bestArea && hArea >= total * minAreaRatio) {
      bestArea = hArea;
      bestHull = hull;
    }
  }

  if (!bestHull) return null;
  return { hull: bestHull, areaRatio: bestArea / total };
}

function sampleEdgeSupport(
  mag: Float32Array,
  width: number,
  height: number,
  quadPx: NormalizedQuad,
): number {
  const pts = quadToArray(quadPx);
  let strongSamples = 0;
  let totalSamples = 0;

  for (let side = 0; side < 4; side += 1) {
    const a = pts[side];
    const b = pts[(side + 1) % 4];
    const len = dist(a, b);
    const steps = Math.max(8, Math.min(48, Math.round(len / 4)));
    for (let s = 1; s < steps; s += 1) {
      const t = s / steps;
      const cx = Math.round(a.x + (b.x - a.x) * t);
      const cy = Math.round(a.y + (b.y - a.y) * t);
      let maxLocal = 0;
      for (let dy = -2; dy <= 2; dy += 1) {
        const py = cy + dy;
        if (py < 0 || py >= height) continue;
        for (let dx = -2; dx <= 2; dx += 1) {
          const px = cx + dx;
          if (px < 0 || px >= width) continue;
          const m = mag[py * width + px];
          if (m > maxLocal) maxLocal = m;
        }
      }
      totalSamples += 1;
      if (maxLocal > 26) strongSamples += 1;
    }
  }

  return totalSamples > 0 ? strongSamples / totalSamples : 0;
}

function samplePaperContrast(
  gray: Float32Array,
  width: number,
  height: number,
  quadPx: NormalizedQuad,
): { insideMean: number; outsideMean: number; diff: number } {
  const pts = quadToArray(quadPx);
  const cx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) / 4;
  const cy = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) / 4;

  // Point-in-convex-quad test via consistent cross-product signs
  const isInside = (px: number, py: number): boolean => {
    for (let i = 0; i < 4; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % 4];
      if ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x) < 0) {
        return false;
      }
    }
    return true;
  };

  let inSum = 0;
  let inCount = 0;
  let outSum = 0;
  let outCount = 0;
  const stride = Math.max(2, Math.floor(Math.min(width, height) / 48));

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const v = gray[y * width + x];
      if (isInside(x, y)) {
        // Ignore very center pixels slightly less? Simple mean works cleanly
        if (Math.hypot(x - cx, y - cy) < Math.min(width, height) * 0.85) {
          inSum += v;
          inCount += 1;
        }
      } else {
        outSum += v;
        outCount += 1;
      }
    }
  }

  const insideMean = inCount > 0 ? inSum / inCount : 200;
  const outsideMean = outCount > 0 ? outSum / outCount : insideMean;
  return {
    insideMean,
    outsideMean,
    diff: insideMean - outsideMean,
  };
}

function tryApproxQuadFromHull(hull: readonly Point2D[]): Point2D[] | null {
  const perim = polygonPerimeter(hull);
  if (perim < 16) return null;

  for (const epsFactor of [0.02, 0.03, 0.045, 0.06, 0.08, 0.1]) {
    const approx = approxPolyDPClosed(hull, perim * epsFactor);
    if (approx.length === 4) {
      return approx;
    }
  }
  return reduceHullToBestQuad(hull);
}

function evaluateCandidateQuad(
  rawCornersPx: readonly Point2D[],
  gray: Float32Array,
  mag: Float32Array,
  width: number,
  height: number,
): { quadNorm: NormalizedQuad; score: number } | null {
  if (rawCornersPx.length !== 4) return null;
  const orderedPx = orderQuadCorners(rawCornersPx);
  if (!isConvexQuad(orderedPx)) return null;

  const totalArea = width * height;
  const area = polygonArea(quadToArray(orderedPx));
  const areaRatio = area / totalArea;
  // Reject tiny specks (< 12% of photo) and near-full-frame borders (> 95%)
  if (areaRatio < 0.12 || areaRatio > 0.95) return null;

  const { minDeg, maxDeg } = quadAngleRangeDeg(orderedPx);
  if (minDeg < 40 || maxDeg > 142) return null;

  const quadNorm: NormalizedQuad = clampNormalizedQuad({
    topLeft: { x: orderedPx.topLeft.x / (width - 1), y: orderedPx.topLeft.y / (height - 1) },
    topRight: { x: orderedPx.topRight.x / (width - 1), y: orderedPx.topRight.y / (height - 1) },
    bottomRight: {
      x: orderedPx.bottomRight.x / (width - 1),
      y: orderedPx.bottomRight.y / (height - 1),
    },
    bottomLeft: {
      x: orderedPx.bottomLeft.x / (width - 1),
      y: orderedPx.bottomLeft.y / (height - 1),
    },
  });

  // Skip quads that hug every single edge of the image (already full-bleed / screenshot)
  if (!hasActivePerspectiveWarp(quadNorm, 0.02)) {
    return null;
  }

  const edgeSupport = sampleEdgeSupport(mag, width, height, orderedPx);
  const contrast = samplePaperContrast(gray, width, height, orderedPx);
  // Require meaningful contrast: either brighter paper interior than desk, or strong 4-side edge support
  const brightnessScore = clamp(contrast.diff / 55, 0, 1);
  const anglePenalty = minDeg < 58 || maxDeg > 125 ? 0.8 : 1;
  const areaScore = clamp((areaRatio - 0.12) / 0.55, 0, 1);

  const score =
    (edgeSupport * 0.48 + brightnessScore * 0.34 + areaScore * 0.18) * anglePenalty;

  // Reject weak hallucinations on already-flat documents / screenshots
  if (edgeSupport < 0.45 && contrast.diff < 22) return null;
  if (score < 0.42) return null;

  return { quadNorm, score };
}

function computeOtsuGray(gray: Float32Array): number {
  const hist = new Uint32Array(256);
  const total = gray.length;
  for (let i = 0; i < total; i += 1) {
    hist[clamp(Math.round(gray[i]), 0, 255)] += 1;
  }
  let sumAll = 0;
  for (let t = 0; t < 256; t += 1) sumAll += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let bestVar = -1;
  let thresh = 140;

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > bestVar) {
      bestVar = between;
      thresh = t;
    }
  }
  return thresh;
}

/**
 * Automatically detects the 4 corner points of a document page inside an RGBA image buffer.
 * Combines Canny edge contour extraction + Douglas-Peucker (approxPolyDP) with an Otsu
 * bright-paper fallback so photos taken on dark/wooden/gray desks are straightened reliably.
 * Clean screenshots or full-bleed flat scans safely return `detected: false` (full frame).
 */
export function autoDetectDocumentQuad(
  sourceRgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
): DocumentQuadDetectionResult {
  if (sourceWidth < 40 || sourceHeight < 40 || sourceRgba.length < sourceWidth * sourceHeight * 4) {
    return {
      detected: false,
      quad: { ...FULL_NORMALIZED_QUAD },
      confidence: 0,
      method: 'full-frame',
    };
  }

  const { gray, width, height } = downsampleGrayscale(sourceRgba, sourceWidth, sourceHeight, 360);
  const blurred = gaussianBlur5x5(gray, width, height);
  const { edges, mag } = computeSobelAndCannyEdges(blurred, width, height);
  const closedEdges = dilateBinary3x3(edges, width, height);

  let best: { quadNorm: NormalizedQuad; score: number; method: 'edge' | 'paper-mask' } | null =
    null;

  // Stage A: Canny edge contour + convex hull + approxPolyDP
  const edgeHull = findLargestComponentHull(closedEdges, width, height, 0.14);
  if (edgeHull) {
    const quadPts = tryApproxQuadFromHull(edgeHull.hull);
    if (quadPts) {
      const evaluated = evaluateCandidateQuad(quadPts, blurred, mag, width, height);
      if (evaluated && evaluated.score >= 0.48) {
        best = { ...evaluated, method: 'edge' };
      }
    }
  }

  // Stage B: Bright-paper Otsu mask fallback (handles soft shadows & textured wooden tables)
  const otsu = computeOtsuGray(blurred);
  const paperMask = new Uint8Array(width * height);
  let brightCount = 0;
  for (let i = 0; i < blurred.length; i += 1) {
    if (blurred[i] >= otsu) {
      paperMask[i] = 1;
      brightCount += 1;
    }
  }
  const brightRatio = brightCount / blurred.length;
  // Only trust bright-paper mask when there is genuine dark/colored background around the page
  if (brightRatio >= 0.14 && brightRatio <= 0.88) {
    const paperHull = findLargestComponentHull(paperMask, width, height, 0.14);
    if (paperHull) {
      const quadPts = tryApproxQuadFromHull(paperHull.hull);
      if (quadPts) {
        const evaluated = evaluateCandidateQuad(quadPts, blurred, mag, width, height);
        if (evaluated && (!best || evaluated.score > best.score)) {
          best = { ...evaluated, method: 'paper-mask' };
        }
      }
    }
  }

  if (!best) {
    return {
      detected: false,
      quad: { ...FULL_NORMALIZED_QUAD },
      confidence: 0,
      method: 'full-frame',
    };
  }

  return {
    detected: true,
    quad: best.quadNorm,
    confidence: clamp(best.score, 0, 1),
    method: best.method,
  };
}
