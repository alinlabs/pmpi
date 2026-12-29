import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveBrandLoaderMetrics,
  shouldRenderInlineLoader,
} from './brand-loader-utils';

test('resolveBrandLoaderMetrics menghitung ukuran stage, logo, dan keliling lingkaran merah sesuai varian', () => {
  const fullscreen = resolveBrandLoaderMetrics('fullscreen');
  const compact = resolveBrandLoaderMetrics('compact');
  const documentMetrics = resolveBrandLoaderMetrics('document');

  assert.ok(fullscreen.stagePx > documentMetrics.stagePx);
  assert.ok(documentMetrics.stagePx > compact.stagePx);
  assert.ok(fullscreen.logoPx < fullscreen.stagePx);
  assert.ok(fullscreen.radius > 0);
  assert.ok(fullscreen.circumference > 0);
  assert.match(fullscreen.primaryDashArray, /^\d+(\.\d+)? \d+(\.\d+)?$/);
  assert.match(compact.secondaryDashArray, /^\d+(\.\d+)? \d+(\.\d+)?$/);
});

test('shouldRenderInlineLoader mencegah loader inline tampil bersamaan saat overlay cetak aktif', () => {
  assert.equal(shouldRenderInlineLoader({ printOverlayActive: false }), true);
  assert.equal(shouldRenderInlineLoader({ printOverlayActive: true }), false);
});
