import assert from 'node:assert/strict';
import test from 'node:test';
import {
  autoDetectDocumentQuad,
  computeNaturalQuadOutputSize,
  FULL_NORMALIZED_QUAD,
  hasActivePerspectiveWarp,
  isConvexQuad,
  orderQuadCorners,
  warpPerspectiveRgba,
  type NormalizedQuad,
  type Point2D,
} from './document-perspective-scanner.ts';

function pointInConvexQuad(px: number, py: number, quadPx: [Point2D, Point2D, Point2D, Point2D]): boolean {
  for (let i = 0; i < 4; i += 1) {
    const a = quadPx[i];
    const b = quadPx[(i + 1) % 4];
    if ((b.x - a.x) * (py - a.y) - (b.y - a.y) * (px - a.x) < 0) {
      return false;
    }
  }
  return true;
}

function makeDeskWithTiltedPaper(params: {
  width: number;
  height: number;
  deskColor: [number, number, number];
  paperColor: [number, number, number];
  quadPx: [Point2D, Point2D, Point2D, Point2D];
  noiseAmp?: number;
}): Uint8ClampedArray {
  const { width, height, deskColor, paperColor, quadPx, noiseAmp = 0 } = params;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const inside = pointInConvexQuad(x, y, quadPx);
      const pseudoNoise = noiseAmp > 0 ? (((x * 37 + y * 17) % 19) - 9) * (noiseAmp / 9) : 0;
      const base = inside ? paperColor : deskColor;
      rgba[idx] = Math.max(0, Math.min(255, Math.round(base[0] + pseudoNoise)));
      rgba[idx + 1] = Math.max(0, Math.min(255, Math.round(base[1] + pseudoNoise)));
      rgba[idx + 2] = Math.max(0, Math.min(255, Math.round(base[2] + pseudoNoise)));
      rgba[idx + 3] = 255;
    }
  }
  // Draw faint simulated text lines inside the paper interior so real-world text edges don't break detection
  const cx = (quadPx[0].x + quadPx[1].x + quadPx[2].x + quadPx[3].x) / 4;
  const cy = (quadPx[0].y + quadPx[1].y + quadPx[2].y + quadPx[3].y) / 4;
  for (let row = -3; row <= 3; row += 1) {
    const ly = Math.round(cy + row * (height * 0.045));
    for (let x = Math.round(cx - width * 0.16); x <= Math.round(cx + width * 0.16); x += 1) {
      if (x < 0 || x >= width || ly < 0 || ly >= height) continue;
      if (!pointInConvexQuad(x, ly, quadPx)) continue;
      for (let t = 0; t < 2; t += 1) {
        const py = ly + t;
        if (py >= height) continue;
        const idx = (py * width + x) * 4;
        rgba[idx] = 32;
        rgba[idx + 1] = 34;
        rgba[idx + 2] = 38;
      }
    }
  }
  return rgba;
}

test('orderQuadCorners sorts shuffled points strictly into TL, TR, BR, BL', () => {
  const shuffled: Point2D[] = [
    { x: 0.85, y: 0.9 }, // BR
    { x: 0.2, y: 0.12 }, // TL
    { x: 0.12, y: 0.86 }, // BL
    { x: 0.78, y: 0.18 }, // TR
  ];
  const ordered = orderQuadCorners(shuffled);
  assert.deepEqual(ordered.topLeft, { x: 0.2, y: 0.12 });
  assert.deepEqual(ordered.topRight, { x: 0.78, y: 0.18 });
  assert.deepEqual(ordered.bottomRight, { x: 0.85, y: 0.9 });
  assert.deepEqual(ordered.bottomLeft, { x: 0.12, y: 0.86 });
  assert.equal(isConvexQuad(ordered), true);
});

test('computeNaturalQuadOutputSize derives dimensions from opposite edge lengths', () => {
  const quad: NormalizedQuad = {
    topLeft: { x: 0.2, y: 0.1 },
    topRight: { x: 0.8, y: 0.15 },
    bottomRight: { x: 0.9, y: 0.9 },
    bottomLeft: { x: 0.1, y: 0.85 },
  };
  const dims = computeNaturalQuadOutputSize(1000, 1200, quad, 1400);
  // Bottom width = 800, left/right height ~ 900 -> portrait output near 800x900
  assert.ok(dims.width >= 780 && dims.width <= 820, `unexpected width ${dims.width}`);
  assert.ok(dims.height >= 880 && dims.height <= 930, `unexpected height ${dims.height}`);

  const capped = computeNaturalQuadOutputSize(2000, 2400, quad, 1000);
  assert.equal(Math.max(capped.width, capped.height), 1000);
});

test('autoDetectDocumentQuad accurately finds a skewed white document on a dark desk', () => {
  const width = 320;
  const height = 240;
  const trueQuadPx: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 78, y: 28 },
    { x: 244, y: 38 },
    { x: 268, y: 214 },
    { x: 50, y: 204 },
  ];
  const rgba = makeDeskWithTiltedPaper({
    width,
    height,
    deskColor: [38, 42, 48],
    paperColor: [242, 240, 236],
    quadPx: trueQuadPx,
    noiseAmp: 6,
  });

  const result = autoDetectDocumentQuad(rgba, width, height);
  assert.equal(result.detected, true, 'expected tilted paper to be detected');
  assert.ok(result.confidence > 0.5, `expected decent confidence, got ${result.confidence}`);

  const expectedNorm: [Point2D, Point2D, Point2D, Point2D] = trueQuadPx.map((p) => ({
    x: p.x / (width - 1),
    y: p.y / (height - 1),
  })) as [Point2D, Point2D, Point2D, Point2D];

  const got = [
    result.quad.topLeft,
    result.quad.topRight,
    result.quad.bottomRight,
    result.quad.bottomLeft,
  ];
  for (let i = 0; i < 4; i += 1) {
    const err = Math.hypot(got[i].x - expectedNorm[i].x, got[i].y - expectedNorm[i].y);
    assert.ok(err < 0.08, `corner ${i} error too high: ${err.toFixed(3)}`);
  }
});

test('autoDetectDocumentQuad finds a white document on a noisy warm wooden table', () => {
  const width = 320;
  const height = 240;
  const trueQuadPx: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 64, y: 32 },
    { x: 248, y: 22 },
    { x: 262, y: 208 },
    { x: 48, y: 212 },
  ];
  const rgba = makeDeskWithTiltedPaper({
    width,
    height,
    deskColor: [122, 86, 56],
    paperColor: [236, 234, 228],
    quadPx: trueQuadPx,
    noiseAmp: 12,
  });

  const result = autoDetectDocumentQuad(rgba, width, height);
  assert.equal(result.detected, true, 'expected paper on wooden table to be detected');
  assert.equal(hasActivePerspectiveWarp(result.quad), true);
});

test('autoDetectDocumentQuad safely returns full frame for flat full-bleed white documents/screenshots', () => {
  const width = 280;
  const height = 360;
  const rgba = new Uint8ClampedArray(width * height * 4);
  rgba.fill(255);
  // Add dark text rows across full white page (no surrounding desk)
  for (let row = 40; row < 320; row += 28) {
    for (let x = 24; x < 250; x += 1) {
      const idx = (row * width + x) * 4;
      rgba[idx] = 24;
      rgba[idx + 1] = 24;
      rgba[idx + 2] = 28;
    }
  }
  const result = autoDetectDocumentQuad(rgba, width, height);
  assert.equal(result.detected, false);
  assert.deepEqual(result.quad, FULL_NORMALIZED_QUAD);
});

test('warpPerspectiveRgba rectifies skewed quad corners to upright opaque rectangle', () => {
  const srcW = 200;
  const srcH = 200;
  const rgba = new Uint8ClampedArray(srcW * srcH * 4);
  // Dark background
  for (let i = 0; i < srcW * srcH; i += 1) {
    rgba[i * 4] = 20;
    rgba[i * 4 + 1] = 20;
    rgba[i * 4 + 2] = 20;
    rgba[i * 4 + 3] = 255;
  }

  // Paint distinct colored patches at the 4 corners of a tilted quad
  const paintDot = (cx: number, cy: number, r: number, color: [number, number, number]) => {
    for (let y = Math.max(0, cy - r); y <= Math.min(srcH - 1, cy + r); y += 1) {
      for (let x = Math.max(0, cx - r); x <= Math.min(srcW - 1, cx + r); x += 1) {
        const idx = (y * srcW + x) * 4;
        rgba[idx] = color[0];
        rgba[idx + 1] = color[1];
        rgba[idx + 2] = color[2];
        rgba[idx + 3] = 255;
      }
    }
  };
  paintDot(40, 30, 12, [255, 0, 0]); // TL red
  paintDot(160, 40, 12, [0, 255, 0]); // TR green
  paintDot(180, 170, 12, [0, 0, 255]); // BR blue
  paintDot(20, 160, 12, [255, 255, 0]); // BL yellow

  const quad: NormalizedQuad = {
    topLeft: { x: 40 / (srcW - 1), y: 30 / (srcH - 1) },
    topRight: { x: 160 / (srcW - 1), y: 40 / (srcH - 1) },
    bottomRight: { x: 180 / (srcW - 1), y: 170 / (srcH - 1) },
    bottomLeft: { x: 20 / (srcW - 1), y: 160 / (srcH - 1) },
  };

  const outW = 100;
  const outH = 100;
  const warped = warpPerspectiveRgba({
    sourceRgba: rgba,
    sourceWidth: srcW,
    sourceHeight: srcH,
    quad,
    outWidth: outW,
    outHeight: outH,
  });

  // Check exact corner mapping
  const tl = [warped[0], warped[1], warped[2], warped[3]];
  const trIdx = (outW - 1) * 4;
  const tr = [warped[trIdx], warped[trIdx + 1], warped[trIdx + 2], warped[trIdx + 3]];
  const blIdx = (outH - 1) * outW * 4;
  const bl = [warped[blIdx], warped[blIdx + 1], warped[blIdx + 2], warped[blIdx + 3]];
  const brIdx = ((outH - 1) * outW + (outW - 1)) * 4;
  const br = [warped[brIdx], warped[brIdx + 1], warped[brIdx + 2], warped[brIdx + 3]];

  assert.deepEqual(tl, [255, 0, 0, 255]);
  assert.deepEqual(tr, [0, 255, 0, 255]);
  assert.deepEqual(br, [0, 0, 255, 255]);
  assert.deepEqual(bl, [255, 255, 0, 255]);

  // Verify every pixel is strictly opaque
  for (let i = 3; i < warped.length; i += 4) {
    assert.equal(warped[i], 255);
  }
});
