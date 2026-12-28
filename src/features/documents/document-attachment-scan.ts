import {
  computeOtsuThreshold,
  estimateAdaptiveWhiteEnvelope,
  renderAutoSignFromNormLuma,
} from './auto-sign-extractor';
import {
  autoDetectDocumentQuad,
  clampNormalizedQuad,
  computeNaturalQuadOutputSize,
  FULL_NORMALIZED_QUAD,
  hasActivePerspectiveWarp,
  warpPerspectiveRgba,
  type NormalizedQuad,
} from './document-perspective-scanner';
import {
  FULL_NORMALIZED_CROP,
  hasActiveCropChange,
  type NormalizedCropRect,
} from './signature-transform-utils';

export type DocumentScanMode = 'scan-bw' | 'scan-color' | 'original';

export interface DocumentAttachmentScanParams {
  mode: DocumentScanMode;
  /** B&W threshold in [15..90] (higher = deeper dark text separation). */
  threshold: number;
  /** Contrast strength in [10..100] (higher = crisper text vs paper). */
  contrast: number;
  /** Background whitening strength in [0..100] for Scan Warna mode. */
  backgroundBoost: number;
  /** Soft edge feathering in [0..100] for Scan B&W mode. */
  feather: number;
}

export interface PixelCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export interface PreparedDocumentScanSource {
  /** Dimensions of the active (perspective-warped) working image buffer. */
  width: number;
  height: number;
  /** Raw RGBA pixels of the active (warped) working buffer flattened over #FFFFFF. */
  rawRgba: Uint8ClampedArray;
  /** Raw Rec.601 luminance [0..255] of the active (warped) working buffer. */
  rawLuma: Float32Array;
  /** Shadow-normalized luminance [0..1] via adaptive white envelope on the warped buffer. */
  normLuma: Float32Array;
  /** Auto-detected crisp readable defaults (defaults to opaque Scan B&W). */
  defaultParams: DocumentAttachmentScanParams;
  /** Original unwarped image dimensions and opaque RGBA pixels for lossless 4-corner adjustment. */
  sourceWidth: number;
  sourceHeight: number;
  sourceRgba: Uint8ClampedArray;
  /** Automatically detected paper boundary on the original image (or full frame). */
  detectedQuad: NormalizedQuad;
  /** Active perspective quad currently applied to produce rawRgba/width/height. */
  activeQuad: NormalizedQuad;
  /** True if automatic edge detection found a confident framed paper boundary. */
  autoDetected: boolean;
  /** Confidence score [0..1] from automatic paper edge detection. */
  detectionConfidence: number;
}

export interface RenderedDocumentAttachmentResult {
  dataUrl: string;
  width: number;
  height: number;
  cropped: boolean;
  perspectiveWarped: boolean;
  sizeBytes: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Strips common image extensions so default upload labels read cleanly while editing.
 */
export function stripAttachmentImageExtension(fileName: string): string {
  return fileName.trim().replace(/\.(png|jpe?g|webp)$/i, '').trim();
}

/**
 * Normalizes a user-edited attachment display name (collapses spaces, trims, caps length).
 */
export function normalizeAttachmentDisplayName(
  rawName: string,
  fallbackName: string,
  maxLength: number = 140,
): string {
  const cleaned = rawName.replace(/\s+/g, ' ').trim();
  if (cleaned) {
    return cleaned.slice(0, maxLength);
  }
  return fallbackName.replace(/\s+/g, ' ').trim().slice(0, maxLength);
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
 * Selects crisp, readable default scan parameters for document photos
 * (printed text, doctor notes, receipts, screenshots) with opaque white paper.
 */
export function computeDefaultDocumentScanParams(
  normLuma: Float32Array,
): DocumentAttachmentScanParams {
  const total = normLuma.length;
  let cutoff = 0.72;

  if (total > 0) {
    const otsu = computeOtsuThreshold(normLuma);
    // Keep slightly gentler bias than signatures so thin printed fonts stay intact
    cutoff = clamp(otsu + 0.02, 0.45, 0.84);

    let darkCount = 0;
    for (let i = 0; i < total; i += 1) {
      if (normLuma[i] < cutoff) darkCount += 1;
    }
    const inkRatio = darkCount / total;
    if (inkRatio > 0.5) {
      const p22 = computePercentile(normLuma, 0.22);
      cutoff = clamp(Math.min(cutoff, p22 + 0.03), 0.3, 0.62);
    }
  }

  // Inverse of renderAutoSignFromNormLuma cutoff = 1 - (threshold / 100) * 0.65
  const threshold = Math.round(clamp(((1 - cutoff) / 0.65) * 100, 15, 90));
  return {
    mode: 'scan-bw',
    threshold,
    contrast: 84,
    backgroundBoost: 78,
    feather: 35,
  };
}

/**
 * Returns initial scan parameters that preserve the untouched original image
 * while keeping calculated threshold/contrast defaults ready if the user
 * manually switches to Scan B&W or Scan Warna inside the editor modal.
 */
export function createOriginalAttachmentScanParams(
  defaultParams: DocumentAttachmentScanParams,
): DocumentAttachmentScanParams {
  return {
    ...defaultParams,
    mode: 'original',
  };
}

/**
 * Converts a normalized [0..1] crop rect into clamped integer source pixel coordinates.
 */
export function computePixelCropRect(
  sourceWidth: number,
  sourceHeight: number,
  crop: NormalizedCropRect,
): PixelCropRect {
  const safeW = Math.max(1, Math.round(sourceWidth));
  const safeH = Math.max(1, Math.round(sourceHeight));

  const x0 = clamp(Math.min(crop.x0, crop.x1), 0, 1);
  const y0 = clamp(Math.min(crop.y0, crop.y1), 0, 1);
  const x1 = clamp(Math.max(crop.x0, crop.x1), x0, 1);
  const y1 = clamp(Math.max(crop.y0, crop.y1), y0, 1);

  const sx = Math.min(safeW - 1, Math.max(0, Math.round(x0 * safeW)));
  const sy = Math.min(safeH - 1, Math.max(0, Math.round(y0 * safeH)));
  const ex = Math.max(sx + 1, Math.min(safeW, Math.round(x1 * safeW)));
  const ey = Math.max(sy + 1, Math.min(safeH, Math.round(y1 * safeH)));

  return {
    sx,
    sy,
    sw: ex - sx,
    sh: ey - sy,
  };
}

/**
 * Scales source dimensions down proportionally so the longest side does not exceed maxSidePx.
 */
export function buildDocumentOutputDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxSidePx: number,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(sourceWidth));
  const safeH = Math.max(1, Math.round(sourceHeight));
  const safeMax = Math.max(1, Math.round(maxSidePx));
  const longest = Math.max(safeW, safeH);
  const scale = longest > safeMax ? safeMax / longest : 1;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

/**
 * Renders document attachment pixels according to the selected scan mode.
 * ALWAYS returns fully opaque RGBA pixels (alpha = 255) over white paper so
 * attachments remain sharp, shadow-free, and maximally legible in PDFs & previews.
 */
export function renderDocumentScanPixels(params: {
  rawRgba: Uint8ClampedArray;
  rawLuma: Float32Array;
  normLuma: Float32Array;
  scanParams: DocumentAttachmentScanParams;
}): Uint8ClampedArray {
  const { rawRgba, rawLuma, normLuma, scanParams } = params;
  const total = normLuma.length;

  if (scanParams.mode === 'original') {
    const out = new Uint8ClampedArray(total * 4);
    for (let i = 0; i < total; i += 1) {
      const idx = i * 4;
      const a = (rawRgba[idx + 3] ?? 255) / 255;
      out[idx] = clamp(Math.round(rawRgba[idx] * a + 255 * (1 - a)), 0, 255);
      out[idx + 1] = clamp(Math.round(rawRgba[idx + 1] * a + 255 * (1 - a)), 0, 255);
      out[idx + 2] = clamp(Math.round(rawRgba[idx + 2] * a + 255 * (1 - a)), 0, 255);
      out[idx + 3] = 255;
    }
    return out;
  }

  if (scanParams.mode === 'scan-bw') {
    // Reuse signature adaptive scan curve with transparency strictly locked to 0 (opaque white paper)
    return renderAutoSignFromNormLuma(normLuma, {
      threshold: clamp(scanParams.threshold, 15, 90),
      contrast: clamp(scanParams.contrast, 10, 100),
      transparency: 0,
      feather: clamp(scanParams.feather, 0, 100),
    }).rgba;
  }

  // 'scan-color': remove shadows & brighten paper to crisp white while preserving ink/stamp colors
  const out = new Uint8ClampedArray(total * 4);
  const bgBoost = clamp(scanParams.backgroundBoost, 0, 100) / 100;
  const contrastNorm = clamp(scanParams.contrast, 10, 100) / 100;
  const whiteCut = 0.99 - bgBoost * 0.17; // 0.99 -> 0.82
  const blackCut = 0.02 + contrastNorm * 0.12; // 0.032 -> 0.14
  const span = Math.max(0.05, whiteCut - blackCut);
  const gamma = 1 + contrastNorm * 0.45; // gently deepens dark text & ink lines

  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const a = (rawRgba[idx + 3] ?? 255) / 255;
    const baseR = rawRgba[idx] * a + 255 * (1 - a);
    const baseG = rawRgba[idx + 1] * a + 255 * (1 - a);
    const baseB = rawRgba[idx + 2] * a + 255 * (1 - a);

    const origL = rawLuma[i] > 1 ? rawLuma[i] : 1;
    const targetL = normLuma[i] * 255;

    let remappedNorm: number;
    if (normLuma[i] >= whiteCut) {
      remappedNorm = 1;
    } else if (normLuma[i] <= blackCut) {
      remappedNorm = 0;
    } else {
      remappedNorm = Math.pow((normLuma[i] - blackCut) / span, gamma);
    }

    const mappedL = remappedNorm * 255;
    // Near paper white -> smoothly snap to clean #FFFFFF without tinting colored stamps
    const paperMix =
      normLuma[i] >= whiteCut
        ? 1
        : normLuma[i] >= whiteCut - 0.1
          ? (normLuma[i] - (whiteCut - 0.1)) / 0.1
          : 0;

    // Preserve chromaticity when scaling RGB toward mapped luminance
    const scale = origL > 4 ? Math.min(4.2, mappedL / origL) : targetL / 255;
    const rLit = baseR * scale;
    const gLit = baseG * scale;
    const bLit = baseB * scale;

    // Slightly pull overly muted off-white highlights toward neutral white
    const rOut = rLit * (1 - paperMix) + 255 * paperMix;
    const gOut = gLit * (1 - paperMix) + 255 * paperMix;
    const bOut = bLit * (1 - paperMix) + 255 * paperMix;

    out[idx] = clamp(Math.round(rOut), 0, 255);
    out[idx + 1] = clamp(Math.round(gOut), 0, 255);
    out[idx + 2] = clamp(Math.round(bOut), 0, 255);
    out[idx + 3] = 255;
  }

  return out;
}

function estimateBase64Bytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.max(1, Math.floor((base64Len * 3) / 4));
}

function computeNormalizedFieldsFromOpaqueRgba(
  rawRgba: Uint8ClampedArray,
  width: number,
  height: number,
): { rawLuma: Float32Array; normLuma: Float32Array; defaultParams: DocumentAttachmentScanParams } {
  const total = width * height;
  const rawLuma = new Float32Array(total);
  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    rawLuma[i] = 0.299 * rawRgba[idx] + 0.587 * rawRgba[idx + 1] + 0.114 * rawRgba[idx + 2];
  }
  const normLuma = estimateAdaptiveWhiteEnvelope(rawLuma, width, height, 0.9);
  const defaultParams = computeDefaultDocumentScanParams(normLuma);
  return { rawLuma, normLuma, defaultParams };
}

/**
 * Pure helper (works in both Node & browser): builds a PreparedDocumentScanSource
 * from an opaque RGBA buffer, optionally running automatic 4-point edge detection
 * and perspective warping BEFORE shadow removal and auto-thresholding.
 */
export function buildPreparedDocumentScanSourceFromRgba(
  sourceRgba: Uint8ClampedArray,
  sourceWidth: number,
  sourceHeight: number,
  options?: {
    autoDetect?: boolean;
    quad?: NormalizedQuad | null;
    maxDimension?: number;
  },
): PreparedDocumentScanSource {
  const maxDimension = options?.maxDimension ?? 1400;
  const detection =
    options?.autoDetect === true
      ? autoDetectDocumentQuad(sourceRgba, sourceWidth, sourceHeight)
      : {
          detected: false,
          quad: { ...FULL_NORMALIZED_QUAD },
          confidence: 0,
          method: 'full-frame' as const,
        };

  const activeQuad = clampNormalizedQuad(options?.quad ?? detection.quad);
  const isWarped = hasActivePerspectiveWarp(activeQuad);

  let workingRgba: Uint8ClampedArray;
  let workingW: number;
  let workingH: number;

  if (isWarped) {
    const dims = computeNaturalQuadOutputSize(
      sourceWidth,
      sourceHeight,
      activeQuad,
      maxDimension,
    );
    workingW = dims.width;
    workingH = dims.height;
    workingRgba = warpPerspectiveRgba({
      sourceRgba,
      sourceWidth,
      sourceHeight,
      quad: activeQuad,
      outWidth: workingW,
      outHeight: workingH,
    });
  } else {
    workingW = sourceWidth;
    workingH = sourceHeight;
    workingRgba = new Uint8ClampedArray(sourceRgba);
  }

  const { rawLuma, normLuma, defaultParams } = computeNormalizedFieldsFromOpaqueRgba(
    workingRgba,
    workingW,
    workingH,
  );

  return {
    width: workingW,
    height: workingH,
    rawRgba: workingRgba,
    rawLuma,
    normLuma,
    defaultParams,
    sourceWidth,
    sourceHeight,
    sourceRgba,
    detectedQuad: detection.quad,
    activeQuad,
    autoDetected: detection.detected,
    detectionConfidence: detection.confidence,
  };
}

/**
 * Re-warps the original unwarped buffer using a user-adjusted 4-corner perspective quad
 * and recomputes adaptive shadow removal & default scan parameters cleanly.
 */
export function rebuildPreparedDocumentScanSourceWithQuad(
  prepared: PreparedDocumentScanSource,
  nextQuad: NormalizedQuad,
  maxDimension: number = 1400,
): PreparedDocumentScanSource {
  const clamped = clampNormalizedQuad(nextQuad);
  const isWarped = hasActivePerspectiveWarp(clamped);

  let workingRgba: Uint8ClampedArray;
  let workingW: number;
  let workingH: number;

  if (isWarped) {
    const dims = computeNaturalQuadOutputSize(
      prepared.sourceWidth,
      prepared.sourceHeight,
      clamped,
      maxDimension,
    );
    workingW = dims.width;
    workingH = dims.height;
    workingRgba = warpPerspectiveRgba({
      sourceRgba: prepared.sourceRgba,
      sourceWidth: prepared.sourceWidth,
      sourceHeight: prepared.sourceHeight,
      quad: clamped,
      outWidth: workingW,
      outHeight: workingH,
    });
  } else {
    workingW = prepared.sourceWidth;
    workingH = prepared.sourceHeight;
    workingRgba = new Uint8ClampedArray(prepared.sourceRgba);
  }

  const { rawLuma, normLuma, defaultParams } = computeNormalizedFieldsFromOpaqueRgba(
    workingRgba,
    workingW,
    workingH,
  );

  return {
    ...prepared,
    width: workingW,
    height: workingH,
    rawRgba: workingRgba,
    rawLuma,
    normLuma,
    defaultParams,
    activeQuad: clamped,
  };
}

function prepareSourceFromImageElement(
  img: HTMLImageElement,
  maxDimension: number,
  options?: { autoDetect?: boolean },
): PreparedDocumentScanSource {
  const natW = Math.max(1, img.naturalWidth || img.width || 1);
  const natH = Math.max(1, img.naturalHeight || img.height || 1);
  const { width, height } = buildDocumentOutputDimensions(natW, natH, maxDimension);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Canvas tidak tersedia di browser ini.');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const imgData = ctx.getImageData(0, 0, width, height);
  const total = width * height;
  const sourceRgba = new Uint8ClampedArray(imgData.data);

  for (let i = 0; i < total; i += 1) {
    const idx = i * 4;
    const a = sourceRgba[idx + 3] / 255;
    const r = sourceRgba[idx] * a + 255 * (1 - a);
    const g = sourceRgba[idx + 1] * a + 255 * (1 - a);
    const b = sourceRgba[idx + 2] * a + 255 * (1 - a);
    sourceRgba[idx] = clamp(Math.round(r), 0, 255);
    sourceRgba[idx + 1] = clamp(Math.round(g), 0, 255);
    sourceRgba[idx + 2] = clamp(Math.round(b), 0, 255);
    sourceRgba[idx + 3] = 255;
  }

  return buildPreparedDocumentScanSourceFromRgba(sourceRgba, width, height, {
    autoDetect: options?.autoDetect ?? false,
    maxDimension,
  });
}

/**
 * Browser helper: loads an image File/Blob without altering perspective or applying scan
 * unless `options.autoDetect` is explicitly set to `true`.
 */
export async function prepareDocumentScanSourceFromFile(
  file: Blob,
  maxDimension: number = 1400,
  options?: { autoDetect?: boolean },
): Promise<PreparedDocumentScanSource> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar lampiran.'));
      el.src = objectUrl;
    });
    return prepareSourceFromImageElement(img, maxDimension, {
      autoDetect: options?.autoDetect ?? false,
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Browser helper: loads an existing image data URL for re-editing scan, crop, or corners.
 * Defaults `autoDetect` to false so already-scanned documents are not double-warped.
 */
export async function prepareDocumentScanSourceFromDataUrl(
  dataUrl: string,
  maxDimension: number = 1400,
  options?: { autoDetect?: boolean },
): Promise<PreparedDocumentScanSource> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memuat ulang gambar lampiran.'));
    el.src = dataUrl;
  });
  return prepareSourceFromImageElement(img, maxDimension, {
    autoDetect: options?.autoDetect ?? false,
  });
}

/**
 * Renders the original unwarped photo buffer onto a canvas (used in the 4-corner editor).
 */
export function renderOriginalSourceToCanvas(
  source: PreparedDocumentScanSource,
): HTMLCanvasElement | null {
  const canvas = document.createElement('canvas');
  canvas.width = source.sourceWidth;
  canvas.height = source.sourceHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(
    new ImageData(
      new Uint8ClampedArray(source.sourceRgba),
      source.sourceWidth,
      source.sourceHeight,
    ),
    0,
    0,
  );
  return canvas;
}

/**
 * Renders the active (warped) prepared document source onto an opaque canvas with the chosen scan mode.
 */
export function renderPreparedDocumentToCanvas(
  source: PreparedDocumentScanSource,
  scanParams: DocumentAttachmentScanParams,
): HTMLCanvasElement | null {
  const rgba = renderDocumentScanPixels({
    rawRgba: source.rawRgba,
    rawLuma: source.rawLuma,
    normLuma: source.normLuma,
    scanParams,
  });

  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.putImageData(
    new ImageData(new Uint8ClampedArray(rgba), source.width, source.height),
    0,
    0,
  );
  return canvas;
}

/**
 * Exports a perspective-rectified, cropped, shadow-removed opaque JPEG data URL
 * ready for storage & PDF embedding.
 */
export function exportPreparedDocumentAttachment(params: {
  source: PreparedDocumentScanSource;
  scanParams: DocumentAttachmentScanParams;
  crop: NormalizedCropRect;
  maxSidePx: number;
  maxDataUrlLength: number;
  jpegQuality?: number;
}): RenderedDocumentAttachmentResult {
  const {
    source,
    scanParams,
    crop,
    maxSidePx,
    maxDataUrlLength,
    jpegQuality = 0.86,
  } = params;

  const fullCanvas = renderPreparedDocumentToCanvas(source, scanParams);
  if (!fullCanvas) {
    throw new Error('Gagal memproses gambar lampiran.');
  }

  const cropped = hasActiveCropChange(crop);
  const perspectiveWarped = hasActivePerspectiveWarp(source.activeQuad);
  const pixelRect = computePixelCropRect(source.width, source.height, crop);
  let targetDims = buildDocumentOutputDimensions(pixelRect.sw, pixelRect.sh, maxSidePx);

  const encodeWith = (width: number, height: number, quality: number): string => {
    const out = document.createElement('canvas');
    out.width = width;
    out.height = height;
    const ctx = out.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas tidak tersedia di browser ini.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      fullCanvas,
      pixelRect.sx,
      pixelRect.sy,
      pixelRect.sw,
      pixelRect.sh,
      0,
      0,
      width,
      height,
    );
    return out.toDataURL('image/jpeg', quality);
  };

  let dataUrl = encodeWith(targetDims.width, targetDims.height, jpegQuality);
  if (dataUrl.length > maxDataUrlLength) {
    dataUrl = encodeWith(targetDims.width, targetDims.height, 0.72);
  }
  if (dataUrl.length > maxDataUrlLength) {
    targetDims = buildDocumentOutputDimensions(
      pixelRect.sw,
      pixelRect.sh,
      Math.max(720, Math.round(maxSidePx * 0.75)),
    );
    dataUrl = encodeWith(targetDims.width, targetDims.height, 0.66);
  }
  if (dataUrl.length > maxDataUrlLength) {
    throw new Error('Ukuran gambar lampiran terlalu besar setelah diproses. Coba potong area yang tidak perlu.');
  }

  return {
    dataUrl,
    width: targetDims.width,
    height: targetDims.height,
    cropped,
    perspectiveWarped,
    sizeBytes: estimateBase64Bytes(dataUrl),
  };
}

/**
 * Fully automatic one-shot scanner helper for multi-file image uploads:
 * detects 4 paper corners, warps flat, removes shadows, applies opaque Scan B&W,
 * and exports a crisp editable JPEG attachment.
 */
export async function autoScanImageFileToResult(
  file: Blob,
  options?: {
    maxSidePx?: number;
    maxDataUrlLength?: number;
  },
): Promise<{ result: RenderedDocumentAttachmentResult; autoDetected: boolean }> {
  const maxSidePx = options?.maxSidePx ?? 1400;
  const maxDataUrlLength = options?.maxDataUrlLength ?? 1_600_000;
  const prepared = await prepareDocumentScanSourceFromFile(file, maxSidePx, {
    autoDetect: true,
  });
  const result = exportPreparedDocumentAttachment({
    source: prepared,
    scanParams: prepared.defaultParams,
    crop: FULL_NORMALIZED_CROP,
    maxSidePx,
    maxDataUrlLength,
  });
  return { result, autoDetected: prepared.autoDetected };
}
