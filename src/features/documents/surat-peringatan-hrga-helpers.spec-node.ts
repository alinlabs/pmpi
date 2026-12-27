import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildSpLegalBasisParagraph,
  buildSpValidityParagraph,
  DEFAULT_SP_HRGA_GUIDANCE_TEXT,
  DEFAULT_SP_HRGA_TEMBUSAN_TEXT,
  DEFAULT_SP_HRGA_VALIDITY_PERIOD,
  normalizeSpQuoteText,
  normalizeSpRuleReference,
  resolveSpGuidanceParagraph,
  resolveSpHrgaLevelMeta,
  resolveSpHrgaProseLabel,
  resolveSpHrgaRulePreset,
  splitSpChronologyParagraphs,
  stripSpAtasPrefix,
} from './surat-peringatan-hrga-helpers';

describe('surat-peringatan-hrga-helpers', () => {
  it('resolves SP_1, SP_2, SP_3 metadata and optional override label', () => {
    assert.equal(resolveSpHrgaLevelMeta('SP_1').proseLabel, 'Surat Peringatan Satu (SP 1)');
    assert.equal(resolveSpHrgaLevelMeta('SP_2').proseLabel, 'Surat Peringatan Kedua (SP 2)');
    assert.equal(resolveSpHrgaLevelMeta('SP_3').proseLabel, 'Surat Peringatan Ketiga (SP 3)');
    assert.equal(resolveSpHrgaProseLabel('SP_2'), 'Surat Peringatan Kedua (SP 2)');
    assert.equal(
      resolveSpHrgaProseLabel('SP_1', 'Surat Peringatan Pertama (SP 1)'),
      'Surat Peringatan Pertama (SP 1)',
    );
  });

  it('provides official Peraturan Perusahaan presets matching reference PDFs', () => {
    const u = resolveSpHrgaRulePreset('PP_26_1U');
    assert.equal(u?.reference, 'Pasal 26 ayat 1U');
    assert.match(u?.quote ?? '', /Tidak mencapai atau tidak memenuhi kinerja/);

    const o = resolveSpHrgaRulePreset('PP_26_1O');
    assert.equal(o?.reference, 'Pasal 26 ayat 1O');
    assert.match(o?.quote ?? '', /Ceroboh melakukan pekerjaan/);
  });

  it('normalizes rule reference, violation basis, and quote wrapper punctuation', () => {
    assert.equal(
      normalizeSpRuleReference('Peraturan Perusahaan Pasal 26 ayat 1U'),
      'Pasal 26 ayat 1U',
    );
    assert.equal(
      stripSpAtasPrefix('atas ketidakcapaian target kunjungan toko per harinya, '),
      'ketidakcapaian target kunjungan toko per harinya',
    );
    assert.equal(
      normalizeSpQuoteText('“Tidak mencapai target.”'),
      'Tidak mencapai target.',
    );
  });

  it('formats legal basis paragraph with bold Peraturan Perusahaan and italic smart quotes', () => {
    const text = buildSpLegalBasisParagraph({
      typeCode: 'SP_2',
      violationBasis: 'atas ketidakcapaian target kunjungan toko per harinya',
      ruleReference: 'Peraturan Perusahaan Pasal 26 ayat 1U',
      ruleQuote:
        'Tidak mencapai atau tidak memenuhi kinerja yang ditetapkan oleh Perusahaan setelah pelaksanaan evaluasi dan tidak ada perbaikan.',
    });

    assert.equal(
      text,
      'Berdasarkan kronologi tersebut, perusahaan menerbitkan Surat Peringatan Kedua (SP 2) kepada Saudara/i atas ketidakcapaian target kunjungan toko per harinya, sebagaimana mengacu pada **Peraturan Perusahaan Pasal 26 ayat 1U**, yaitu: *“Tidak mencapai atau tidak memenuhi kinerja yang ditetapkan oleh Perusahaan setelah pelaksanaan evaluasi dan tidak ada perbaikan.”*',
    );

    const withoutQuote = buildSpLegalBasisParagraph({
      typeCode: 'SP_1',
      violationBasis: 'kelalaian dalam menjalankan pekerjaannya',
      ruleReference: 'Pasal 26 ayat 1O',
      ruleQuote: '',
    });
    assert.equal(
      withoutQuote,
      'Berdasarkan kronologi tersebut, perusahaan menerbitkan Surat Peringatan Satu (SP 1) kepada Saudara/i atas kelalaian dalam menjalankan pekerjaannya, sebagaimana mengacu pada **Peraturan Perusahaan Pasal 26 ayat 1O**.',
    );
  });

  it('splits chronology paragraphs on blank lines while preserving single-block line joins and italics', () => {
    const blocks = splitSpChronologyParagraphs(
      'Ybs terlewat untuk melakukan penagihan nota.\n\nSerta tidak melakukan konfirmasi ke *customer* atas nota tersebut.',
    );
    assert.deepEqual(blocks, [
      'Ybs terlewat untuk melakukan penagihan nota.',
      'Serta tidak melakukan konfirmasi ke *customer* atas nota tersebut.',
    ]);
  });

  it('builds validity and guidance paragraphs with defaults and custom overrides', () => {
    assert.equal(
      buildSpValidityParagraph(''),
      `Surat Peringatan ini berlaku selama ${DEFAULT_SP_HRGA_VALIDITY_PERIOD} terhitung mulai tanggal dikeluarkannya Surat Peringatan (SP) ini.`,
    );
    assert.equal(
      buildSpValidityParagraph('selama 3 (tiga) bulan'),
      'Surat Peringatan ini berlaku selama 3 (tiga) bulan terhitung mulai tanggal dikeluarkannya Surat Peringatan (SP) ini.',
    );
    assert.equal(resolveSpGuidanceParagraph(''), DEFAULT_SP_HRGA_GUIDANCE_TEXT);
    assert.equal(resolveSpGuidanceParagraph('Harap diperbaiki.'), 'Harap diperbaiki.');
    assert.equal(DEFAULT_SP_HRGA_TEMBUSAN_TEXT, 'Atasan terkait');
  });
});
