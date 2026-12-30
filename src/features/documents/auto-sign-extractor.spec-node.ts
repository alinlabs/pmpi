import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAutoSignScanAndAlpha,
  computeAdaptiveCutoff,
  computeDefaultScanParams,
  computeOtsuThreshold,
  estimateAdaptiveWhiteEnvelope,
  findInkBoundingBox,
  renderAutoSignFromNormLuma,
} from './auto-sign-extractor';

test('computeOtsuThreshold separates bimodal light paper and dark ink distributions', () => {
  const bimodal = new Float32Array(100);
  // 85% light paper (~0.88), 15% dark ink (~0.18)
  for (let i = 0; i < 85; i += 1) bimodal[i] = 0.88;
  for (let i = 85; i < 100; i += 1) bimodal[i] = 0.18;

  const threshold = computeOtsuThreshold(bimodal);
  assert.ok(threshold > 0.18 && threshold < 0.88, `unexpected threshold=${threshold}`);
});

test('computeAdaptiveCutoff guards against heavy dark shadows over 45% area', () => {
  const mostlyDark = new Float32Array(100);
  for (let i = 0; i < 70; i += 1) mostlyDark[i] = 0.35;
  for (let i = 70; i < 100; i += 1) mostlyDark[i] = 0.9;

  const { cutoff, inkRatio } = computeAdaptiveCutoff(mostlyDark);
  assert.ok(cutoff <= 0.62, `expected clamped shadow cutoff <= 0.62, got ${cutoff}`);
  assert.ok(inkRatio <= 1 && inkRatio >= 0);
});

test('estimateAdaptiveWhiteEnvelope normalizes uneven paper lighting to bright white', () => {
  const w = 32;
  const h = 32;
  const luma = new Float32Array(w * h);

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      luma[y * w + x] = 140 + (x / (w - 1)) * 95;
    }
  }
  for (let y = 8; y < 24; y += 1) {
    luma[y * w + 6] = 28;
  }

  const normalized = estimateAdaptiveWhiteEnvelope(luma, w, h, 0.9);
  const leftPaper = normalized[4 * w + 2];
  const rightPaper = normalized[4 * w + 28];
  const ink = normalized[16 * w + 6];

  assert.ok(leftPaper > 0.85, `expected shadowed paper brightened > 0.85, got ${leftPaper}`);
  assert.ok(rightPaper > 0.9, `expected bright paper > 0.9, got ${rightPaper}`);
  assert.ok(ink < 0.35, `expected ink to remain dark < 0.35, got ${ink}`);
});

test('applyAutoSignScanAndAlpha removes gray/yellow paper background (including closed loops) and outputs pure black ink alpha', () => {
  const w = 40;
  const h = 40;
  const rgba = new Uint8ClampedArray(w * h * 4);

  for (let i = 0; i < w * h; i += 1) {
    rgba[i * 4] = 205;
    rgba[i * 4 + 1] = 200;
    rgba[i * 4 + 2] = 190;
    rgba[i * 4 + 3] = 255;
  }

  for (let y = 10; y <= 30; y += 1) {
    for (let x = 10; x <= 30; x += 1) {
      const onBorder = x <= 12 || x >= 28 || y <= 12 || y >= 28;
      if (onBorder) {
        const idx = (y * w + x) * 4;
        rgba[idx] = 22;
        rgba[idx + 1] = 28;
        rgba[idx + 2] = 48;
      }
    }
  }

  const result = applyAutoSignScanAndAlpha(rgba, w, h);

  const outerIdx = (2 * w + 2) * 4;
  assert.equal(result.rgba[outerIdx + 3], 0);

  const innerLoopIdx = (20 * w + 20) * 4;
  assert.equal(result.rgba[innerLoopIdx + 3], 0);

  const inkIdx = (11 * w + 20) * 4;
  assert.equal(result.rgba[inkIdx], 0);
  assert.equal(result.rgba[inkIdx + 1], 0);
  assert.equal(result.rgba[inkIdx + 2], 0);
  assert.ok(result.rgba[inkIdx + 3] >= 245, `expected strong ink alpha, got ${result.rgba[inkIdx + 3]}`);
});

test('renderAutoSignFromNormLuma responds to transparency and threshold sliders and findInkBoundingBox trims empty margins tightly', () => {
  const w = 20;
  const h = 20;
  const normLuma = new Float32Array(w * h).fill(0.95);
  // Dark ink block in [6..12, 8..10]
  for (let y = 8; y <= 10; y += 1) {
    for (let x = 6; x <= 12; x += 1) {
      normLuma[y * w + x] = 0.2;
    }
  }
  const defaults = computeDefaultScanParams(normLuma);
  assert.ok(defaults.threshold >= 15 && defaults.threshold <= 90);

  // Opaque mode (transparency = 0) keeps white paper opaque (alpha 255)
  const opaque = renderAutoSignFromNormLuma(normLuma, {
    ...defaults,
    transparency: 0,
  });
  assert.equal(opaque.rgba[3], 255);
  assert.equal(opaque.rgba[0], 255);

  // Transparent mode (transparency = 95) clears paper to alpha 0
  const cutout = renderAutoSignFromNormLuma(normLuma, {
    ...defaults,
    transparency: 95,
  });
  assert.equal(cutout.rgba[3], 0);

  const bbox = findInkBoundingBox(cutout.rgba, w, h, 48);
  assert.ok(bbox);
  assert.equal(bbox.minX, 6);
  assert.equal(bbox.maxX, 12);
  assert.equal(bbox.minY, 8);
  assert.equal(bbox.maxY, 10);
  assert.equal(bbox.width, 7);
  assert.equal(bbox.height, 3);
});
