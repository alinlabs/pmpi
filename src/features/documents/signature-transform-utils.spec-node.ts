import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FULL_NORMALIZED_CROP,
  clampBoxWithinBounds,
  composeNormalizedCrop,
  hasActiveCropChange,
  panCropRect,
  resizeRectFromHandle8,
  updateCropFromHandle8,
} from './signature-transform-utils';

test('resizeRectFromHandle8 resizes sides independently while anchoring the opposite edge', () => {
  const start = { x: 100, y: 100, width: 200, height: 100 };

  const right = resizeRectFromHandle8(start, 'e', 50, 0);
  assert.deepEqual(right, { x: 100, y: 100, width: 250, height: 100 });

  const left = resizeRectFromHandle8(start, 'w', 40, 0);
  assert.deepEqual(left, { x: 140, y: 100, width: 160, height: 100 });

  const top = resizeRectFromHandle8(start, 'n', 0, -30);
  assert.deepEqual(top, { x: 100, y: 70, width: 200, height: 130 });

  const bottom = resizeRectFromHandle8(start, 's', 0, 25);
  assert.deepEqual(bottom, { x: 100, y: 100, width: 200, height: 125 });
});

test('resizeRectFromHandle8 resizes corners proportionally with opposite corner pinned', () => {
  const start = { x: 100, y: 100, width: 200, height: 100 };
  const se = resizeRectFromHandle8(start, 'se', -100, -50);
  assert.equal(se.x, 100);
  assert.equal(se.y, 100);
  assert.equal(se.width, 100);
  assert.equal(se.height, 50);

  const nw = resizeRectFromHandle8(start, 'nw', 50, 25);
  assert.equal(nw.x + nw.width, 300);
  assert.equal(nw.y + nw.height, 200);
});

test('clampBoxWithinBounds and resizeRectFromHandle8 never exceed padded canvas edges', () => {
  const clampedNegative = clampBoxWithinBounds(
    { x: -120, y: -80, width: 200, height: 90 },
    480,
    360,
    6,
  );
  assert.deepEqual(clampedNegative, { x: 6, y: 6, width: 200, height: 90 });

  const clampedOverflow = clampBoxWithinBounds(
    { x: 400, y: 310, width: 200, height: 90 },
    480,
    360,
    6,
  );
  assert.deepEqual(clampedOverflow, { x: 274, y: 264, width: 200, height: 90 });

  const start = { x: 100, y: 100, width: 200, height: 100 };
  const bounds = { width: 480, height: 360, padding: 6 };
  const overRight = resizeRectFromHandle8(start, 'e', 500, 0, 24, 4000, 4000, bounds);
  assert.equal(overRight.x + overRight.width, 474);

  const overTopLeft = resizeRectFromHandle8(start, 'nw', -500, -500, 24, 4000, 4000, bounds);
  assert.ok(overTopLeft.x >= 6);
  assert.ok(overTopLeft.y >= 6);
});

test('updateCropFromHandle8 clamps edges within [0..1] and respects minimum span', () => {
  const step1 = updateCropFromHandle8(FULL_NORMALIZED_CROP, 'w', 0.2, 0, 0.1, 0.1);
  assert.equal(step1.x0, 0.2);
  assert.equal(step1.x1, 1);

  const step2 = updateCropFromHandle8(step1, 'e', -0.95, 0, 0.1, 0.1);
  assert.ok(Math.abs(step2.x1 - 0.3) < 1e-6);

  const clampedOut = updateCropFromHandle8(step2, 'n', 0, -0.5, 0.1, 0.1);
  assert.equal(clampedOut.y0, 0);
});

test('composeNormalizedCrop and panCropRect preserve composed coordinates', () => {
  const first = { x0: 0.2, y0: 0.1, x1: 0.8, y1: 0.9 };
  const second = { x0: 0.25, y0: 0.25, x1: 0.75, y1: 0.75 };
  const composed = composeNormalizedCrop(first, second);
  assert.ok(Math.abs(composed.x0 - 0.35) < 1e-6);
  assert.ok(Math.abs(composed.x1 - 0.65) < 1e-6);
  assert.ok(Math.abs(composed.y0 - 0.3) < 1e-6);
  assert.ok(Math.abs(composed.y1 - 0.7) < 1e-6);

  const panned = panCropRect({ x0: 0.1, y0: 0.1, x1: 0.5, y1: 0.5 }, -0.5, 0.8);
  assert.equal(panned.x0, 0);
  assert.equal(panned.x1, 0.4);
  assert.equal(panned.y1, 1);
  assert.equal(hasActiveCropChange(FULL_NORMALIZED_CROP), false);
  assert.equal(hasActiveCropChange(composed), true);
});
