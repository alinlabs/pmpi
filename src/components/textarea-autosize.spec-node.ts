import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeTextareaMetrics,
  parseLineHeightPx,
  parsePx,
} from './textarea-autosize.ts';

test('parsePx parses positive numbers and falls back cleanly', () => {
  assert.equal(parsePx('22px'), 22);
  assert.equal(parsePx('8.5px'), 8.5);
  assert.equal(parsePx('auto', 12), 12);
  assert.equal(parsePx(undefined, 4), 4);
});

test('parseLineHeightPx handles px values and normal fallback', () => {
  assert.equal(parseLineHeightPx('22px', '14px'), 22);
  assert.equal(parseLineHeightPx('normal', '14px'), 22);
  assert.equal(parseLineHeightPx('normal', '12px'), 19);
});

test('computeTextareaMetrics clamps empty textarea to 1 line regardless of scrollHeight', () => {
  const result = computeTextareaMetrics({
    scrollHeight: 96,
    valueLength: 0,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
    minLines: 1,
    maxLines: 3,
  });

  assert.deepEqual(result, {
    heightPx: 40,
    minHeightPx: 40,
    maxHeightPx: 84,
    overflowY: 'hidden',
  });
});

test('computeTextareaMetrics grows smoothly from 1 to 3 lines without scrollbars', () => {
  const oneLine = computeTextareaMetrics({
    scrollHeight: 38,
    valueLength: 12,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
  });
  assert.deepEqual(oneLine, {
    heightPx: 40,
    minHeightPx: 40,
    maxHeightPx: 84,
    overflowY: 'hidden',
  });

  const twoLines = computeTextareaMetrics({
    scrollHeight: 60,
    valueLength: 48,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
  });
  assert.deepEqual(twoLines, {
    heightPx: 62,
    minHeightPx: 40,
    maxHeightPx: 84,
    overflowY: 'hidden',
  });

  const threeLines = computeTextareaMetrics({
    scrollHeight: 82,
    valueLength: 110,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
  });
  assert.deepEqual(threeLines, {
    heightPx: 84,
    minHeightPx: 40,
    maxHeightPx: 84,
    overflowY: 'hidden',
  });
});

test('computeTextareaMetrics caps at 3 lines and enables internal scroll beyond 3 lines', () => {
  const fiveLines = computeTextareaMetrics({
    scrollHeight: 126,
    valueLength: 240,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
  });

  assert.deepEqual(fiveLines, {
    heightPx: 84,
    minHeightPx: 40,
    maxHeightPx: 84,
    overflowY: 'auto',
  });
});

test('computeTextareaMetrics ignores 1px subpixel rounding noise at line 3', () => {
  const slightSubpixel = computeTextareaMetrics({
    scrollHeight: 83,
    valueLength: 105,
    lineHeight: 22,
    paddingY: 16,
    borderY: 2,
  });

  assert.equal(slightSubpixel.heightPx, 84);
  assert.equal(slightSubpixel.overflowY, 'hidden');
});
