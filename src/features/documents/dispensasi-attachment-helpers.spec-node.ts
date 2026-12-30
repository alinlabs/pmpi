import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeAttachmentCropAndFit,
  isSafeAttachmentImageDataUrl,
} from './dispensasi-attachment-helpers';

test('isSafeAttachmentImageDataUrl validates png/jpeg/webp data URLs and rejects invalid values', () => {
  assert.equal(isSafeAttachmentImageDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeAttachmentImageDataUrl('data:image/jpeg;base64,/9j/4AAQ='), true);
  assert.equal(isSafeAttachmentImageDataUrl('data:image/webp;base64,UklGRg=='), true);
  assert.equal(isSafeAttachmentImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), false);
  assert.equal(isSafeAttachmentImageDataUrl('https://evil.example/img.png'), false);
  assert.equal(isSafeAttachmentImageDataUrl(''), false);
});

test('computeAttachmentCropAndFit preserves landscape images and center-crops tall portrait images', () => {
  // Landscape 1200x600 in 88x72mm slot -> fits without cropping
  const wide = computeAttachmentCropAndFit({
    naturalWidth: 1200,
    naturalHeight: 600,
    maxWidthMm: 88,
    maxHeightMm: 72,
  });
  assert.equal(wide.cropped, false);
  assert.equal(wide.drawWidthMm, 88);
  assert.equal(wide.drawHeightMm, 44);
  assert.equal(wide.cropY, 0);
  assert.equal(wide.cropHeight, 600);

  // Tall phone screenshot 1080x2400 in 88x72mm slot -> center-cropped vertically
  const tall = computeAttachmentCropAndFit({
    naturalWidth: 1080,
    naturalHeight: 2400,
    maxWidthMm: 88,
    maxHeightMm: 72,
  });
  assert.equal(tall.cropped, true);
  assert.equal(tall.drawWidthMm, 88);
  assert.equal(tall.drawHeightMm, 72);
  assert.equal(tall.cropWidth, 1080);
  assert.ok(tall.cropHeight < 2400);
  assert.ok(tall.cropY > 0);
  assert.equal(Math.round(tall.cropY * 2 + tall.cropHeight), 2400);
});
