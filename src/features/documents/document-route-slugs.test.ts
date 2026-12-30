import assert from 'node:assert/strict';
import test from 'node:test';
import { submissionCategorySchema } from '../../data/schemas/submission-type-schema';
import {
  buildDocumentDetailPath,
  buildDocumentEditPath,
  buildDocumentFormPath,
  DOCUMENT_CATEGORY_SLUGS,
  getDocumentSlug,
  isCanonicalDocumentSlug,
  RESERVED_DOCUMENT_ROUTE_SEGMENTS,
  resolveCategoryFromRouteParam,
} from './document-route-slugs';

test('every submission category has a unique non-reserved slug', () => {
  const categories = submissionCategorySchema.options;
  const slugs = categories.map((category) => getDocumentSlug(category));

  assert.equal(Object.keys(DOCUMENT_CATEGORY_SLUGS).length, categories.length);
  assert.equal(new Set(slugs).size, categories.length);

  for (const slug of slugs) {
    assert.match(slug, /^[a-z0-9-]+$/);
    assert.equal(
      RESERVED_DOCUMENT_ROUTE_SEGMENTS.has(slug),
      false,
      `Slug ${slug} collides with a reserved /dokumen route`,
    );
  }
});

test('maps requested HRGA document slugs cleanly', () => {
  assert.equal(getDocumentSlug('surat-pkwt'), 'perjanjian-kerja');
  assert.equal(getDocumentSlug('surat-offering'), 'offering-letter');
  assert.equal(getDocumentSlug('surat-phk'), 'pb-phk');
  assert.equal(getDocumentSlug('risalah-bipartite'), 'risalah-bipartit');

  assert.equal(buildDocumentFormPath('surat-pkwt'), '/dokumen/perjanjian-kerja');
  assert.equal(buildDocumentFormPath('surat-offering'), '/dokumen/offering-letter');
  assert.equal(buildDocumentFormPath('surat-phk'), '/dokumen/pb-phk');
  assert.equal(buildDocumentFormPath('risalah-bipartite'), '/dokumen/risalah-bipartit');
  assert.equal(
    buildDocumentFormPath('surat-pkwt', 'employeeId=emp-1'),
    '/dokumen/perjanjian-kerja?employeeId=emp-1',
  );
  assert.equal(
    buildDocumentDetailPath('surat-phk', 'doc-123'),
    '/dokumen/pb-phk/doc-123',
  );
  assert.equal(
    buildDocumentEditPath('surat-offering', 'doc-456'),
    '/dokumen/offering-letter/doc-456/ubah',
  );
});

test('resolves both new slugs and legacy internal category keys', () => {
  assert.equal(resolveCategoryFromRouteParam('perjanjian-kerja'), 'surat-pkwt');
  assert.equal(resolveCategoryFromRouteParam('surat-pkwt'), 'surat-pkwt');
  assert.equal(resolveCategoryFromRouteParam('offering-letter'), 'surat-offering');
  assert.equal(resolveCategoryFromRouteParam('surat-offering'), 'surat-offering');
  assert.equal(resolveCategoryFromRouteParam('pb-phk'), 'surat-phk');
  assert.equal(resolveCategoryFromRouteParam('surat-phk'), 'surat-phk');
  assert.equal(resolveCategoryFromRouteParam('risalah-bipartit'), 'risalah-bipartite');
  assert.equal(resolveCategoryFromRouteParam('risalah-bipartite'), 'risalah-bipartite');

  assert.equal(isCanonicalDocumentSlug('perjanjian-kerja', 'surat-pkwt'), true);
  assert.equal(isCanonicalDocumentSlug('surat-pkwt', 'surat-pkwt'), false);
  assert.equal(isCanonicalDocumentSlug('pb-phk', 'surat-phk'), true);
  assert.equal(isCanonicalDocumentSlug('surat-phk', 'surat-phk'), false);
});

test('rejects reserved static routes and unknown params', () => {
  for (const reserved of RESERVED_DOCUMENT_ROUTE_SEGMENTS) {
    assert.equal(resolveCategoryFromRouteParam(reserved), null);
  }
  assert.equal(resolveCategoryFromRouteParam(''), null);
  assert.equal(resolveCategoryFromRouteParam(null), null);
  assert.equal(resolveCategoryFromRouteParam('dokumen-tidak-ada'), null);
});
