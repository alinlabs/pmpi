import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERASER_THICKNESS_CONFIG,
  PEN_THICKNESS_CONFIG,
  clampEraserThickness,
  clampPenThickness,
  computeStrokeSegmentWidth,
  computeStrokeVelocity,
  countDrawnPoints,
} from './signature-stroke-utils';

test('clampPenThickness clamps and snaps values to pen step bounds', () => {
  assert.equal(clampPenThickness('ballpoint', 0.2), PEN_THICKNESS_CONFIG.ballpoint.min);
  assert.equal(clampPenThickness('ballpoint', 20), PEN_THICKNESS_CONFIG.ballpoint.max);
  assert.equal(clampPenThickness('ballpoint', 3.24), 3);
  assert.equal(clampPenThickness('ballpoint', 3.26), 3.5);
  assert.equal(clampPenThickness('ballpoint', Number.NaN), PEN_THICKNESS_CONFIG.ballpoint.defaultValue);

  assert.equal(clampPenThickness('fountain', 0.5), PEN_THICKNESS_CONFIG.fountain.min);
  assert.equal(clampPenThickness('fountain', 18), PEN_THICKNESS_CONFIG.fountain.max);
  assert.equal(clampPenThickness('fountain', 5.4), 5.5);
});

test('clampEraserThickness clamps and snaps eraser size within bounds', () => {
  assert.equal(clampEraserThickness(1), ERASER_THICKNESS_CONFIG.min);
  assert.equal(clampEraserThickness(120), ERASER_THICKNESS_CONFIG.max);
  assert.equal(clampEraserThickness(17.2), 18);
  assert.equal(clampEraserThickness(16.9), 16);
  assert.equal(clampEraserThickness(Number.NaN), ERASER_THICKNESS_CONFIG.defaultValue);
});

test('computeStrokeVelocity calculates px/ms safely and guards zero/negative duration', () => {
  assert.equal(
    computeStrokeVelocity({ x: 0, y: 0, time: 10 }, { x: 30, y: 40, time: 10 }),
    0,
  );
  assert.equal(
    computeStrokeVelocity({ x: 0, y: 0, time: 20 }, { x: 10, y: 0, time: 10 }),
    0,
  );
  assert.equal(
    computeStrokeVelocity({ x: 0, y: 0, time: 0 }, { x: 3, y: 4, time: 10 }),
    0.5,
  );
  assert.equal(
    computeStrokeVelocity({ x: 0, y: 0, time: 0 }, { x: 1000, y: 0, time: 1 }),
    6,
  );
});

test('computeStrokeSegmentWidth keeps ballpoint uniform and tapers fountain pen by velocity', () => {
  const ballSlow = computeStrokeSegmentWidth({
    penType: 'ballpoint',
    baseThickness: 3,
    velocity: 0.05,
  });
  const ballFast = computeStrokeSegmentWidth({
    penType: 'ballpoint',
    baseThickness: 3,
    velocity: 2.5,
  });
  assert.equal(ballSlow, 3);
  assert.equal(ballFast, 3);

  const fountainSlow = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness: 4,
    velocity: 0.05,
  });
  const fountainFast = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness: 4,
    velocity: 2.8,
  });
  assert.ok(fountainSlow > fountainFast, `expected slow (${fountainSlow}) > fast (${fountainFast})`);

  // Higher stylus pressure thickens fountain strokes
  const fountainLight = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness: 4,
    velocity: 0.8,
    pressure: 0.15,
  });
  const fountainFirm = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness: 4,
    velocity: 0.8,
    pressure: 0.95,
  });
  assert.ok(fountainFirm > fountainLight, `expected firm (${fountainFirm}) > light (${fountainLight})`);

  // Smoothing against prevWidth avoids sudden jumps
  const smoothed = computeStrokeSegmentWidth({
    penType: 'fountain',
    baseThickness: 4,
    velocity: 2.8,
    prevWidth: fountainSlow,
  });
  assert.ok(smoothed < fountainSlow && smoothed > fountainFast);
});

test('countDrawnPoints sums points across draw and erase strokes', () => {
  assert.equal(countDrawnPoints([]), 0);
  assert.equal(
    countDrawnPoints([
      { penType: 'ballpoint', thickness: 2.5, points: [{ x: 0, y: 0, time: 0 }, { x: 1, y: 1, time: 5 }] },
      { penType: 'fountain', mode: 'erase', thickness: 18, points: [{ x: 2, y: 2, time: 10 }] },
    ]),
    3,
  );
});
