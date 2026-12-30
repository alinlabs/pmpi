import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocumentOutputDimensions,
  buildPreparedDocumentScanSourceFromRgba,
  computeDefaultDocumentScanParams,
  computePixelCropRect,
  createOriginalAttachmentScanParams,
  normalizeAttachmentDisplayName,
  renderDocumentScanPixels,
  stripAttachmentImageExtension,
} from './document-attachment-scan';
import { FULL_NORMALIZED_QUAD } from './document-perspective-scanner';
import { estimateAdaptiveWhiteEnvelope } from './auto-sign-extractor';

test('computeDefaultDocumentScanParams selects readable opaque scan-bw defaults', () => {
  const bimodal = new Float32Array(120);
  for (let i = 0; i < 100; i += 1) bimodal[i] = 0.92;
  for (let i = 100; i < 120; i += 1) bimodal[i] = 0.16;

  const params = computeDefaultDocumentScanParams(bimodal);
  assert.equal(params.mode, 'scan-bw');
  assert.ok(params.threshold >= 15 && params.threshold <= 90);
  assert.ok(params.contrast >= 10 && params.contrast <= 100);
  assert.ok(params.backgroundBoost >= 0 && params.backgroundBoost <= 100);
});

test('renderDocumentScanPixels keeps scan-bw completely opaque with crisp white background and dark text', () => {
  const w = 36;
  const h = 36;
  const rawRgba = new Uint8ClampedArray(w * h * 4);
  const rawLuma = new Float32Array(w * h);

  // Uneven shadow gradient on paper + dark text block in the middle
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const idx = i * 4;
      const paperVal = Math.round(145 + (x / (w - 1)) * 90);
      const isText = y >= 14 && y <= 20 && x >= 6 && x <= 14;
      const r = isText ? 28 : paperVal;
      const g = isText ? 30 : Math.max(0, paperVal - 6);
      const b = isText ? 36 : Math.max(0, paperVal - 16);
      rawRgba[idx] = r;
      rawRgba[idx + 1] = g;
      rawRgba[idx + 2] = b;
      rawRgba[idx + 3] = 255;
      rawLuma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  const normLuma = estimateAdaptiveWhiteEnvelope(rawLuma, w, h, 0.9);
  const defaults = computeDefaultDocumentScanParams(normLuma);
  const out = renderDocumentScanPixels({
    rawRgba,
    rawLuma,
    normLuma,
    scanParams: defaults,
  });

  // Every pixel MUST remain 100% opaque (no transparency!)
  for (let i = 0; i < w * h; i += 1) {
    assert.equal(out[i * 4 + 3], 255, `pixel ${i} should be opaque`);
  }

  // Shadowed paper on left should be brightened to pure white
  const shadowedPaperIdx = (4 * w + 2) * 4;
  assert.equal(out[shadowedPaperIdx], 255);
  assert.equal(out[shadowedPaperIdx + 1], 255);
  assert.equal(out[shadowedPaperIdx + 2], 255);

  // Dark text stroke inside shadowed region should remain crisp dark ink
  const textIdx = (17 * w + 9) * 4;
  assert.ok(out[textIdx] < 80, `expected dark scanned text, got ${out[textIdx]}`);
});

test('renderDocumentScanPixels scan-color removes gray shadow while preserving blue stamp color and full opacity', () => {
  const w = 24;
  const h = 24;
  const rawRgba = new Uint8ClampedArray(w * h * 4);
  const rawLuma = new Float32Array(w * h);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const i = y * w + x;
      const idx = i * 4;
      const isBlueStamp = y >= 10 && y <= 14 && x >= 10 && x <= 14;
      const r = isBlueStamp ? 28 : 195;
      const g = isBlueStamp ? 72 : 190;
      const b = isBlueStamp ? 190 : 178;
      rawRgba[idx] = r;
      rawRgba[idx + 1] = g;
      rawRgba[idx + 2] = b;
      rawRgba[idx + 3] = 255;
      rawLuma[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    }
  }

  const normLuma = estimateAdaptiveWhiteEnvelope(rawLuma, w, h, 0.9);
  const out = renderDocumentScanPixels({
    rawRgba,
    rawLuma,
    normLuma,
    scanParams: {
      mode: 'scan-color',
      threshold: 50,
      contrast: 75,
      backgroundBoost: 80,
      feather: 30,
    },
  });

  const paperIdx = (2 * w + 2) * 4;
  assert.equal(out[paperIdx + 3], 255);
  assert.equal(out[paperIdx], 255);
  assert.equal(out[paperIdx + 1], 255);
  assert.equal(out[paperIdx + 2], 255);

  const stampIdx = (12 * w + 12) * 4;
  assert.equal(out[stampIdx + 3], 255);
  assert.ok(
    out[stampIdx + 2] > out[stampIdx] + 50,
    `expected blue stamp tint preserved, got rgb(${out[stampIdx]},${out[stampIdx + 1]},${out[stampIdx + 2]})`,
  );
});

test('renderDocumentScanPixels original mode flattens transparent input onto opaque white', () => {
  const rawRgba = new Uint8ClampedArray([
    0, 0, 0, 0,
    20, 40, 200, 255,
  ]);
  const rawLuma = new Float32Array([255, 50]);
  const normLuma = new Float32Array([1, 0.2]);

  const out = renderDocumentScanPixels({
    rawRgba,
    rawLuma,
    normLuma,
    scanParams: {
      mode: 'original',
      threshold: 50,
      contrast: 80,
      backgroundBoost: 70,
      feather: 30,
    },
  });

  assert.deepEqual(Array.from(out.slice(0, 4)), [255, 255, 255, 255]);
  assert.deepEqual(Array.from(out.slice(4, 8)), [20, 40, 200, 255]);
});

test('computePixelCropRect and buildDocumentOutputDimensions clamp and scale safely', () => {
  const full = computePixelCropRect(1000, 800, { x0: 0, y0: 0, x1: 1, y1: 1 });
  assert.deepEqual(full, { sx: 0, sy: 0, sw: 1000, sh: 800 });

  const sub = computePixelCropRect(1000, 800, { x0: 0.1, y0: 0.25, x1: 0.6, y1: 0.75 });
  assert.deepEqual(sub, { sx: 100, sy: 200, sw: 500, sh: 400 });

  const clamped = computePixelCropRect(100, 100, { x0: -0.2, y0: 0.99, x1: 1.3, y1: 0.99 });
  assert.ok(clamped.sx === 0 && clamped.sw === 100 && clamped.sh >= 1);

  assert.deepEqual(buildDocumentOutputDimensions(2000, 1000, 1400), {
    width: 1400,
    height: 700,
  });
  assert.deepEqual(buildDocumentOutputDimensions(640, 480, 1400), {
    width: 640,
    height: 480,
  });
});

test('stripAttachmentImageExtension and normalizeAttachmentDisplayName handle user-edited names cleanly', () => {
  assert.equal(stripAttachmentImageExtension('surat-dokter.JPG'), 'surat-dokter');
  assert.equal(stripAttachmentImageExtension('bukti.webp'), 'bukti');
  assert.equal(stripAttachmentImageExtension('berkas.pdf'), 'berkas.pdf');

  assert.equal(
    normalizeAttachmentDisplayName('  Surat   Dokter Jeremy  ', 'default.jpg'),
    'Surat Dokter Jeremy',
  );
  assert.equal(
    normalizeAttachmentDisplayName('   ', 'Lampiran Default'),
    'Lampiran Default',
  );
  const long = normalizeAttachmentDisplayName('A'.repeat(200), 'fallback', 140);
  assert.equal(long.length, 140);
});

test('createOriginalAttachmentScanParams forces original mode while keeping scan tuning defaults', () => {
  const base = {
    mode: 'scan-bw' as const,
    threshold: 64,
    contrast: 84,
    backgroundBoost: 78,
    feather: 35,
  };
  const initial = createOriginalAttachmentScanParams(base);
  assert.deepEqual(initial, {
    ...base,
    mode: 'original',
  });
  assert.equal(base.mode, 'scan-bw');
});

test('buildPreparedDocumentScanSourceFromRgba does not auto-detect or warp perspective by default', () => {
  const w = 64;
  const h = 64;
  const sourceRgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const inPaper = x >= 10 && x <= 54 && y >= 10 && y <= 54;
      const val = inPaper ? 245 : 25;
      sourceRgba[idx] = val;
      sourceRgba[idx + 1] = val;
      sourceRgba[idx + 2] = val;
      sourceRgba[idx + 3] = 255;
    }
  }

  const prepared = buildPreparedDocumentScanSourceFromRgba(sourceRgba, w, h);
  assert.equal(prepared.autoDetected, false);
  assert.equal(prepared.width, w);
  assert.equal(prepared.height, h);
  assert.deepEqual(prepared.activeQuad, FULL_NORMALIZED_QUAD);
  assert.deepEqual(prepared.detectedQuad, FULL_NORMALIZED_QUAD);
});
