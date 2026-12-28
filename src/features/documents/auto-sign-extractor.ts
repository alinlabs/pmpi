import {
  SIGNATURE_LANDSCAPE_ASPECT_RATIO,
  fitCropIntoAspectBox,
  type ProcessedSignatureImage,
} from './employee-signature-store';

export interface AutoSignExtractionOptions {
  /** Maximum working dimension during pixel scanning for fast mobile & desktop speed. */
  maxDimension?: number;
  /** Output PNG max width (defaults to 640 for 4:3 landscape). */
  maxWidth?: number;
  /** Output PNG max height (defaults to 480 for 4:3 landscape). */
  maxHeight?: number;
  /** Output aspect ratio (defaults to 4:3 landscape). */
  aspectRatio?: number;
  /** Contrast strength in [0.1..1.0]. Higher = sharper B&W separation. */
  contrast?: number;
}

export interface AutoSignScanParams {
  /** B&W scan threshold in [15..90] (higher = more aggressive dark separation). */
  threshold: number;
  /** Scan contrast in [10..100] (higher = crisper B&W edges). */
  contrast: number;
  /** Background transparency strength in [0..100] (higher = clears more off-white/gray). */
  transparency: number;
  /** Anti-aliased edge softness in [0..100]. */
  feather: number;
}

export interface AutoSignPixelResult {
  rgba: Uint8ClampedArray;
  cutoff: number;
  inkRatio: number;
}

export interface PreparedAutoSignSource {
  width: number;
  height: number;
  /** Raw Rec.601 luminance [0..255] flattened onto white background. */
  rawLuma: Float32Array;
  /** Shadow-normalized luminance [0..1] via adaptive white-envelope at default contrast. */
  normLuma: Float32Array;
  /** Auto-detected optimal slider defaults from Otsu thresholding. */
  defaultParams: AutoSignScanParams;
}

export interface TrimmedAutoSignBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Computes optimal global threshold in [0..1] using Otsu's method
 * (maximizes between-class variance on a 256-bin luminance histogram).
 */
export function computeOtsuThreshold(normLuma: Float32Array): number {
  const total = normLuma.length;
  if (total === 0) return 0.7;

  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i += 1) {
    const bin = clamp(Math.round(normLuma[i] * 255), 0, 255);
    hist[bin] += 1;
  }

  let sumAll = 0;
  for (let i = 0; i < 256; i += 1) {
    sumAll += i * hist[i];
  }

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestT = 180;

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;

    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sumAll - sumB) / wF;
    const diff = mB - mF;
    const betweenVar = wB * wF * diff * diff;
    if (betweenVar > maxVar) {
      maxVar = betweenVar;
      bestT = t;
    }
  }

  return bestT / 255;
}

function computePercentile(normLuma: Float32Array, percentile: number): number {
  const total = normLuma.length;
  if (total === 0) return 0.5;
  const hist = new Uint32Array(256);
  for (let i = 0; i < total; i += 1) {
    const bin = clamp(Math.round(normLuma[i] * 255), 0, 255);
    hist[bin] += 1;
  }
  const targetCount = Math.max(1, Math.floor(total * clamp(percentile, 0, 1)));
  let acc = 0;
  for (let i = 0; i < 256; i += 1) {
    acc += hist[i];
    if (acc >= targetCount) return i / 255;
  }
  return 1;
}

/**
 * Selects an automatic cutoff for signature scanning using Otsu + thin-ink bias,
 * with a dark-shadow sanity guard when ink ratio exceeds 45%.
 */
export function computeAdaptiveCutoff(normLuma: Float32Array): {
  cutoff: number;
  inkRatio: number;
} {
  const total = normLuma.length;
  if (total === 0) return { cutoff: 0.72, inkRatio: 0 };

  const otsu = computeOtsuThreshold(normLuma);
  let cutoff = clamp(otsu + 0.04, 0.48, 0.86);

  let darkCount = 0;
  for (let i = 0; i < total; i += 1) {
    if (normLuma[i] < cutoff) darkCount += 1;
  }
  let inkRatio = darkCount / total;

  // Sanity guard: signatures rarely exceed 45% area; shift down if heavy shadow dominates
  if (inkRatio > 0.45) {
    const p20 = computePercentile(normLuma, 0.2);
    cutoff = clamp(Math.min(cutoff, p20 + 0.02), 0.3, 0.62);
    darkCount = 0;
    for (let i = 0; i < total; i += 1) {
      if (normLuma[i] < cutoff) darkCount += 1;
    }
    inkRatio = darkCount / total;
  }

  return { cutoff, inkRatio };
}

/**
 * Converts an auto-detected cutoff [0.3..0.86] into user-friendly slider defaults
 * matching README_IMAGE_AUTO_SIGN.md ranges.
 */
export function computeDefaultScanParams(normLuma: Float32Array): AutoSignScanParams {
  const { cutoff } = computeAdaptiveCutoff(normLuma);
  // cutoff = 1 - (threshold / 100) * 0.65 -> inverse mapping
  const threshold = Math.round(clamp(((1 - cutoff) / 0.65) * 100, 15, 90));
  return {
    threshold,
    contrast: 88,
    transparency: 92,
    feather: 30,
  };
}

/**
 * Estimates uneven paper illumination via coarse local-max grid + morphological
 * dilation + 2-pass separable box blur, then normalizes pixel luminance into [0..1].
 */
export function estimateAdaptiveWhiteEnvelope(
  luma: Float32Array,
  width: number,
  height: number,
  contrast: number = 0.88,
): Float32Array {
  const total = width * height;
  const normLuma = new Float32Array(total);
  if (total === 0) return normLuma;

  const maxGrid = 96;
  const maxSide = Math.max(width, height);
  const gScale = maxSide > maxGrid ? maxGrid / maxSide : 1;
  const gW = Math.max(6, Math.round(width * gScale));
  const gH = Math.max(6, Math.round(height * gScale));
  const gMax = new Float32Array(gW * gH);

  // 1. Coarse local maximum (captures paper brightness, skips thin ink strokes)
  for (let gy = 0; gy < gH; gy += 1) {
    const y0 = Math.floor((gy * height) / gH);
    const y1 = Math.min(height, Math.max(y0 + 1, Math.floor(((gy + 1) * height) / gH)));
    const syStep = Math.max(1, Math.floor((y1 - y0) / 4));
    for (let gx = 0; gx < gW; gx += 1) {
      const x0 = Math.floor((gx * width) / gW);
      const x1 = Math.min(width, Math.max(x0 + 1, Math.floor(((gx + 1) * width) / gW)));
      const sxStep = Math.max(1, Math.floor((x1 - x0) / 4));
      let m = 0;
      for (let py = y0; py < y1; py += syStep) {
        const rowOffset = py * width;
        for (let px = x0; px < x1; px += sxStep) {
          const v = luma[rowOffset + px];
          if (v > m) m = v;
        }
      }
      gMax[gy * gW + gx] = m > 0 ? m : 250;
    }
  }

  // 2. Separable morphological dilation to bridge over thick signature strokes
  const dilR = Math.max(2, Math.round(Math.min(gW, gH) * 0.05));
  const dilH = new Float32Array(gW * gH);
  const dilV = new Float32Array(gW * gH);

  for (let gy = 0; gy < gH; gy += 1) {
    const row = gy * gW;
    for (let gx = 0; gx < gW; gx += 1) {
      let m = 0;
      const start = Math.max(0, gx - dilR);
      const end = Math.min(gW - 1, gx + dilR);
      for (let kx = start; kx <= end; kx += 1) {
        const v = gMax[row + kx];
        if (v > m) m = v;
      }
      dilH[row + gx] = m;
    }
  }

  for (let gy = 0; gy < gH; gy += 1) {
    for (let gx = 0; gx < gW; gx += 1) {
      let m = 0;
      const start = Math.max(0, gy - dilR);
      const end = Math.min(gH - 1, gy + dilR);
      for (let ky = start; ky <= end; ky += 1) {
        const v = dilH[ky * gW + gx];
        if (v > m) m = v;
      }
      dilV[gy * gW + gx] = m;
    }
  }

  // 3. 2-pass separable box blur for smooth shadow envelope without halos
  const bgMap = new Float32Array(dilV);
  const tmp = new Float32Array(gW * gH);
  const smoothR = 2;

  for (let pass = 0; pass < 2; pass += 1) {
    for (let gy = 0; gy < gH; gy += 1) {
      const row = gy * gW;
      for (let gx = 0; gx < gW; gx += 1) {
        let sum = 0;
        let cnt = 0;
        const start = Math.max(0, gx - smoothR);
        const end = Math.min(gW - 1, gx + smoothR);
        for (let kx = start; kx <= end; kx += 1) {
          sum += bgMap[row + kx];
          cnt += 1;
        }
        tmp[row + gx] = sum / cnt;
      }
    }
    for (let gy = 0; gy < gH; gy += 1) {
      for (let gx = 0; gx < gW; gx += 1) {
        let sum = 0;
        let cnt = 0;
        const start = Math.max(0, gy - smoothR);
        const end = Math.min(gH - 1, gy + smoothR);
        for (let ky = start; ky <= end; ky += 1) {
          sum += tmp[ky * gW + gx];
          cnt += 1;
        }
        bgMap[gy * gW + gx] = sum / cnt;
      }
    }
  }

  // 4. Bilinear upsampling + white-envelope gain normalization
  const targetWhite = 250;
  const flattenStrength = 0.65 + 0.35 * clamp(contrast, 0.1, 1);
  const scaleX = (gW - 1) / Math.max(1, width - 1);
  const scaleY = (gH - 1) / Math.max(1, height - 1);

  for (let y = 0; y < height; y += 1) {
    const fy = y * scaleY;
    const y0 = Math.min(gH - 1, Math.floor(fy));
    const y1 = Math.min(gH - 1, y0 + 1);
    const wy = fy - y0;
    const row0 = y0 * gW;
    const row1 = y1 * gW;
    const pRow = y * width;

    for (let x = 0; x < width; x += 1) {
      const fx = x * scaleX;
      const x0 = Math.min(gW - 1, Math.floor(fx));
      const x1 = Math.min(gW - 1, x0 + 1);
      const wx = fx - x0;

      const top = bgMap[row0 + x0] * (1 - wx) + bgMap[row0 + x1] * wx;
      const bot = bgMap[row1 + x0] * (1 - wx) + bgMap[row1 + x1] * wx;
      const localBg = top * (1 - wy) + bot * wy;

      let gain = 1;
      if (localBg > 40 && localBg < targetWhite) {
        const rawGain = Math.min(3.6, targetWhite / localBg);
        gain = 1 + (rawGain - 1) * flattenStrength;
      }
      const idx = pRow + x;
      normLuma[idx] = Math.min(1, (luma[idx] * gain) / 255);
    }
  }

  return normLuma;
}

/**
 * Fast per-pixel render from precomputed shadow-normalized luminance [0..1]
 * using interactive scan contrast, threshold, transparency, and feather sliders.
 * Runs in a few ms so modal seekbars feel instantaneous at 60fps.
 */
export function renderAutoSignFromNormLuma(
  normLuma: Float32Array,
  params: AutoSignScanParams,
): AutoSignPixelResult {
  const total = normLuma.length;
  const output = new Uint8ClampedArray(total * 4);

  const c = clamp(params.contrast, 10, 100) / 100;
  const cutoff = clamp(1 - (clamp(params.threshold, 15, 90) / 100) * 0.65, 0.3, 0.92);
  const softBase = 0.44 * Math.pow(1 - c, 1.35) + 0.035;
  const featherFactor = 0.35 + (clamp(params.feather, 0, 100) / 100) * 1.15;
  const softWidth = softBase * featherFactor;

  const blackPoint = Math.max(0.01, cutoff - softWidth * 0.85);
  const whitePoint = Math.min(0.995, cutoff + softWidth * 0.45);
  const invSpan = 1 / Math.max(0.01, whitePoint - blackPoint);

  // Transparency [0..100]: 0 = keep white paper opaque, 100 = remove even faint gray background
  const transRatio = clamp(params.transparency, 0, 100) / 100;
  const transparentWhiteCut = 252 - transRatio * 72; // 252 -> 180
  const transparentBlackCut = Math.max(12, Math.min(transparentWhiteCut - 20, 55 + (1 - transRatio) * 80));
  const invTransSpan = 1 / Math.max(1, transparentWhiteCut - transparentBlackCut);

  let darkCount = 0;

  for (let i = 0; i < total; i += 1) {
    const nl = normLuma[i];
    let mappedL: number;
    if (nl >= whitePoint) {
      mappedL = 1;
    } else if (nl <= blackPoint) {
      mappedL = nl * Math.max(0, 0.14 * (1 - c));
    } else {
      const t = (nl - blackPoint) * invSpan;
      mappedL = t * t * (3 - 2 * t);
    }

    const gray = clamp(Math.round(mappedL >= 0.992 ? 255 : mappedL * 255), 0, 255);
    if (gray < 200) darkCount += 1;

    const idx = i * 4;
    if (transRatio <= 0.01) {
      // Opaque B&W scan mode
      output[idx] = gray;
      output[idx + 1] = gray;
      output[idx + 2] = gray;
      output[idx + 3] = 255;
      continue;
    }

    // Smooth inverted Luminance-to-Alpha (clears closed loops inside letters too)
    let alpha: number;
    if (gray >= transparentWhiteCut) {
      alpha = 0;
    } else if (gray <= transparentBlackCut) {
      alpha = 255;
    } else {
      const t = (transparentWhiteCut - gray) * invTransSpan;
      alpha = Math.round(t * t * (3 - 2 * t) * 255);
    }

    // When fully transparent blend off (transRatio < 1), keep light gray-white RGB proportional
    // so mid-opacity paper fades naturally; at high transparency lock RGB to pure crisp black (no halo).
    if (alpha <= 4) {
      output[idx] = 0;
      output[idx + 1] = 0;
      output[idx + 2] = 0;
      output[idx + 3] = 0;
    } else if (transRatio >= 0.6) {
      output[idx] = 0;
      output[idx + 1] = 0;
      output[idx + 2] = 0;
      output[idx + 3] = alpha >= 251 ? 255 : alpha;
    } else {
      // Partial transparency blends smoothly between opaque scan gray and pure-black cutout
      const blendToBlack = transRatio / 0.6;
      const outR = Math.round(gray * (1 - blendToBlack));
      const outAlpha = Math.round(255 * (1 - blendToBlack) + alpha * blendToBlack);
      output[idx] = outR;
      output[idx + 1] = outR;
      output[idx + 2] = outR;
      output[idx + 3] = outAlpha;
    }
  }

  return {
    rgba: output,
    cutoff,
    inkRatio: total > 0 ? darkCount / total : 0,
  };
}

/**
 * Runs the full zero-config signature scan & transparent PNG cutout on raw RGBA pixels.
 */
export function applyAutoSignScanAndAlpha(
  sourceRgba: Uint8ClampedArray,
  width: number,
  height: number,
  contrast: number = 0.88,
): AutoSignPixelResult {
  const total = width * height;
  const luma = new Float32Array(total);

  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const a = sourceRgba[idx + 3] / 255;
    const r = sourceRgba[idx] * a + 255 * (1 - a);
    const g = sourceRgba[idx + 1] * a + 255 * (1 - a);
    const b = sourceRgba[idx + 2] * a + 255 * (1 - a);
    luma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const normLuma = estimateAdaptiveWhiteEnvelope(luma, width, height, contrast);
  const defaults = computeDefaultScanParams(normLuma);
  defaults.contrast = Math.round(clamp(contrast * 100, 10, 100));
  return renderAutoSignFromNormLuma(normLuma, defaults);
}

/**
 * Finds the tightest bounding box containing visible signature ink pixels.
 */
export function findInkBoundingBox(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  alphaThreshold: number = 48,
): TrimmedAutoSignBounds | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      const idx = (row + x) * 4;
      const a = rgba[idx + 3];
      if (a < alphaThreshold) continue;
      // Ignore near-white opaque background pixels when transparency slider is lowered
      const lum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      if (a >= 250 && lum >= 242) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) return null;
  return {
    minX,
    minY,
    maxX,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
  };
}

/**
 * Decodes an uploaded image into a precomputed shadow-normalized source so
 * modal scan & transparency seekbars update in real time without recomputing blur maps.
 */
export async function prepareAutoSignSourceFromDataUrl(
  dataUrl: string,
  maxDimension: number = 1200,
): Promise<PreparedAutoSignSource> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memuat gambar tanda tangan.'));
    el.src = dataUrl;
  });

  const natW = img.naturalWidth || img.width;
  const natH = img.naturalHeight || img.height;
  if (natW <= 0 || natH <= 0) {
    throw new Error('Ukuran gambar tidak valid.');
  }

  const scale =
    Math.max(natW, natH) > maxDimension ? maxDimension / Math.max(natW, natH) : 1;
  const width = Math.max(1, Math.round(natW * scale));
  const height = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas 2D context tidak tersedia.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const total = width * height;
  const rawLuma = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const a = imgData.data[idx + 3] / 255;
    const r = imgData.data[idx] * a + 255 * (1 - a);
    const g = imgData.data[idx + 1] * a + 255 * (1 - a);
    const b = imgData.data[idx + 2] * a + 255 * (1 - a);
    rawLuma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
  }

  const normLuma = estimateAdaptiveWhiteEnvelope(rawLuma, width, height, 0.88);
  const defaultParams = computeDefaultScanParams(normLuma);

  return { width, height, rawLuma, normLuma, defaultParams };
}

/**
 * Renders a PreparedAutoSignSource with custom scan/transparency slider params
 * into a tightly trimmed transparent PNG canvas (zero wasted empty borders).
 */
export function renderPreparedAutoSignToCanvas(
  source: PreparedAutoSignSource,
  params: AutoSignScanParams,
): HTMLCanvasElement | null {
  const result = renderAutoSignFromNormLuma(source.normLuma, params);
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = source.width;
  fullCanvas.height = source.height;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) return null;

  const imgData = new ImageData(
    new Uint8ClampedArray(result.rgba),
    source.width,
    source.height,
  );
  fullCtx.putImageData(imgData, 0, 0);

  // Tightly crop away all empty transparent area (only 2px safe anti-alias rim)
  const bbox =
    findInkBoundingBox(result.rgba, source.width, source.height, 48) ??
    findInkBoundingBox(result.rgba, source.width, source.height, 12);
  if (!bbox) {
    return fullCanvas;
  }

  const pad = 2;
  const cropX = Math.max(0, bbox.minX - pad);
  const cropY = Math.max(0, bbox.minY - pad);
  const cropW = Math.min(source.width - cropX, bbox.width + pad * 2);
  const cropH = Math.min(source.height - cropY, bbox.height + pad * 2);

  const trimmed = document.createElement('canvas');
  trimmed.width = Math.max(1, cropW);
  trimmed.height = Math.max(1, cropH);
  const tCtx = trimmed.getContext('2d');
  if (!tCtx) return fullCanvas;
  tCtx.drawImage(fullCanvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  return trimmed;
}

/**
 * Reads an uploaded image File/Blob into a normalized data URL (capped at maxDimension)
 * so the modal can keep the raw pre-scan source for live Gear slider adjustments.
 */
export async function readImageFileToNormalizedDataUrl(
  file: Blob,
  maxDimension: number = 1400,
): Promise<{ dataUrl: string; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal memuat gambar tanda tangan.'));
      el.src = objectUrl;
    });

    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    if (natW <= 0 || natH <= 0) {
      throw new Error('Ukuran gambar tidak valid.');
    }

    const scale =
      Math.max(natW, natH) > maxDimension ? maxDimension / Math.max(natW, natH) : 1;
    const width = Math.max(1, Math.round(natW * scale));
    const height = Math.max(1, Math.round(natH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context tidak tersedia.');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      width,
      height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * End-to-end client-side Auto-Sign Extractor (zero-config):
 * 1. Decodes any uploaded image format (JPG, PNG, WebP, BMP, etc.) into RGBA Canvas
 * 2. Applies document scan contrast enhancement & adaptive shadow removal
 * 3. Converts paper background (including closed loops) to full PNG transparency
 * 4. Tightly fits detected ink centered into a crisp 4:3 landscape lossless PNG data URL
 */
export async function extractSignatureImageToPngDataUrl(
  file: Blob,
  options: AutoSignExtractionOptions = {},
): Promise<ProcessedSignatureImage> {
  const maxDimension = options.maxDimension ?? 1400;
  const maxWidth = options.maxWidth ?? 640;
  const maxHeight = options.maxHeight ?? 480;
  const aspectRatio = options.aspectRatio ?? SIGNATURE_LANDSCAPE_ASPECT_RATIO;
  const contrast = options.contrast ?? 0.88;

  const normalized = await readImageFileToNormalizedDataUrl(file, maxDimension);
  const prepared = await prepareAutoSignSourceFromDataUrl(normalized.dataUrl, maxDimension);
  const params = { ...prepared.defaultParams, contrast: Math.round(clamp(contrast * 100, 10, 100)) };
  const trimmed = renderPreparedAutoSignToCanvas(prepared, params);

  if (!trimmed) {
    throw new Error('Gagal memproses gambar tanda tangan.');
  }

  const placement = fitCropIntoAspectBox({
    cropWidth: trimmed.width,
    cropHeight: trimmed.height,
    maxWidth,
    maxHeight,
    aspectRatio,
  });

  const outCanvas = document.createElement('canvas');
  outCanvas.width = placement.outWidth;
  outCanvas.height = placement.outHeight;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Canvas keluaran tidak tersedia.');
  }
  outCtx.clearRect(0, 0, placement.outWidth, placement.outHeight);
  outCtx.drawImage(
    trimmed,
    0,
    0,
    trimmed.width,
    trimmed.height,
    placement.drawX,
    placement.drawY,
    placement.drawWidth,
    placement.drawHeight,
  );

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: placement.outWidth,
    height: placement.outHeight,
  };
}
