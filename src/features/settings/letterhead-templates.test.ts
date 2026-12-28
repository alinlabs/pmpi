import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LETTERHEAD_TEMPLATE_IDS,
  LETTERHEAD_TEMPLATES,
  getLetterheadTemplateMeta,
  isValidLetterheadTemplateId,
  resolveEffectiveLetterheadVariant,
} from './letterhead-templates';

test('LETTERHEAD_TEMPLATES defines metadata for every template ID with default first', () => {
  assert.equal(LETTERHEAD_TEMPLATES.length, LETTERHEAD_TEMPLATE_IDS.length);
  assert.equal(LETTERHEAD_TEMPLATES[0]?.id, 'default');
  assert.deepEqual(
    LETTERHEAD_TEMPLATES.map((item) => item.id),
    [...LETTERHEAD_TEMPLATE_IDS],
  );
  for (const template of LETTERHEAD_TEMPLATES) {
    assert.ok(template.label.trim().length > 0);
    assert.ok(template.description.trim().length > 0);
  }
});

test('resolveEffectiveLetterheadVariant keeps document default when template is default', () => {
  assert.equal(resolveEffectiveLetterheadVariant('default', 'kop-surat'), 'kop-surat');
  assert.equal(resolveEffectiveLetterheadVariant('default', 'logo-kiri'), 'logo-kiri');
  assert.equal(resolveEffectiveLetterheadVariant(undefined, 'kop-surat'), 'kop-surat');
});

test('resolveEffectiveLetterheadVariant overrides document default when explicit template selected', () => {
  assert.equal(resolveEffectiveLetterheadVariant('logo-kiri', 'kop-surat'), 'logo-kiri');
  assert.equal(resolveEffectiveLetterheadVariant('logo-tengah', 'logo-kiri'), 'logo-tengah');
  assert.equal(
    resolveEffectiveLetterheadVariant('logo-kiri-alamat', 'kop-surat'),
    'logo-kiri-alamat',
  );
  assert.equal(
    resolveEffectiveLetterheadVariant('minimalis-teks', 'kop-surat'),
    'minimalis-teks',
  );
});

test('getLetterheadTemplateMeta and isValidLetterheadTemplateId validate unknown IDs safely', () => {
  assert.equal(isValidLetterheadTemplateId('kop-surat'), true);
  assert.equal(isValidLetterheadTemplateId('logo-kiri'), true);
  assert.equal(isValidLetterheadTemplateId('non-existent'), false);
  assert.equal(getLetterheadTemplateMeta('non-existent').id, 'default');
  assert.equal(getLetterheadTemplateMeta('logo-tengah').label, 'Kop Logo Tengah');
});
