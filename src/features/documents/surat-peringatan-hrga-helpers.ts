export const SP_HRGA_LEVEL_CODES = ['SP_1', 'SP_2', 'SP_3'] as const;

export type SpHrgaLevelCode = (typeof SP_HRGA_LEVEL_CODES)[number];

export type SpHrgaRulePresetCode = 'PP_26_1U' | 'PP_26_1O' | 'CUSTOM';

export interface SpHrgaLevelMeta {
  code: SpHrgaLevelCode;
  shortCode: string;
  badgeLabel: string;
  subtypeLabel: string;
  proseLabel: string;
}

export interface SpHrgaRulePreset {
  code: SpHrgaRulePresetCode;
  label: string;
  reference: string;
  quote: string;
}

export const SP_HRGA_LEVEL_META: Record<SpHrgaLevelCode, SpHrgaLevelMeta> = {
  SP_1: {
    code: 'SP_1',
    shortCode: 'SP 1',
    badgeLabel: 'SP 1',
    subtypeLabel: 'Surat Peringatan Satu (SP 1)',
    proseLabel: 'Surat Peringatan Satu (SP 1)',
  },
  SP_2: {
    code: 'SP_2',
    shortCode: 'SP 2',
    badgeLabel: 'SP 2',
    subtypeLabel: 'Surat Peringatan Kedua (SP 2)',
    proseLabel: 'Surat Peringatan Kedua (SP 2)',
  },
  SP_3: {
    code: 'SP_3',
    shortCode: 'SP 3',
    badgeLabel: 'SP 3',
    subtypeLabel: 'Surat Peringatan Ketiga (SP 3)',
    proseLabel: 'Surat Peringatan Ketiga (SP 3)',
  },
};

export const SP_HRGA_RULE_PRESETS: readonly SpHrgaRulePreset[] = [
  {
    code: 'PP_26_1U',
    label: 'Pasal 26 ayat 1U — Tidak mencapai / memenuhi kinerja',
    reference: 'Pasal 26 ayat 1U',
    quote:
      'Tidak mencapai atau tidak memenuhi kinerja yang ditetapkan oleh Perusahaan setelah pelaksanaan evaluasi dan tidak ada perbaikan.',
  },
  {
    code: 'PP_26_1O',
    label: 'Pasal 26 ayat 1O — Ceroboh / lalai dalam melakukan pekerjaan',
    reference: 'Pasal 26 ayat 1O',
    quote:
      'Ceroboh melakukan pekerjaan yang dapat menimbulkan kecelakaan kerja / bahaya bagi dirinya sendiri atau orang lain atau merugikan Perusahaan.',
  },
  {
    code: 'CUSTOM',
    label: 'Pasal / Ketentuan Lainnya (Tulis Manual)',
    reference: '',
    quote: '',
  },
] as const;

export const DEFAULT_SP_HRGA_VALIDITY_PERIOD = '6 (enam) bulan';

export const SP_HRGA_VALIDITY_PRESETS = [
  '3 (tiga) bulan',
  '6 (enam) bulan',
  '12 (dua belas) bulan',
] as const;

export const DEFAULT_SP_HRGA_GUIDANCE_TEXT =
  'Melalui surat peringatan ini, perusahaan berharap saudara/i dapat memperbaiki perilaku dan kinerja dimasa yang akan datang. Apabila terjadi kesalahan baik untuk kesalahan yang sama atau lainnya kami akan mengambil tindakan sesuai dengan ketentuan yang berlaku.';

export const DEFAULT_SP_HRGA_TEMBUSAN_TEXT = 'Atasan terkait';

export function resolveSpHrgaLevelMeta(typeCode?: string): SpHrgaLevelMeta {
  const normalized = (typeCode ?? '').trim().toUpperCase();
  if (normalized === 'SP_2' || normalized === 'SP 2') {
    return SP_HRGA_LEVEL_META.SP_2;
  }
  if (normalized === 'SP_3' || normalized === 'SP 3') {
    return SP_HRGA_LEVEL_META.SP_3;
  }
  return SP_HRGA_LEVEL_META.SP_1;
}

export function resolveSpHrgaProseLabel(
  typeCode?: string,
  customOverride?: string,
): string {
  const trimmedOverride = (customOverride ?? '').trim();
  if (trimmedOverride) return trimmedOverride;
  return resolveSpHrgaLevelMeta(typeCode).proseLabel;
}

export function resolveSpHrgaRulePreset(
  code?: string,
): SpHrgaRulePreset | undefined {
  const normalized = (code ?? '').trim().toUpperCase();
  return SP_HRGA_RULE_PRESETS.find((item) => item.code === normalized);
}

export function normalizeSpRuleReference(value?: string): string {
  const trimmed = (value ?? '').trim().replace(/^peraturan perusahaan\s+/i, '');
  return trimmed.trim();
}

export function stripSpAtasPrefix(value?: string): string {
  const trimmed = (value ?? '').trim().replace(/^atas\s+/i, '');
  return trimmed.replace(/[,\s]+$/, '').trim();
}

export function normalizeSpQuoteText(value?: string): string {
  return (value ?? '')
    .trim()
    .replace(/^[“"'_]+|[”"'_]+$/g, '')
    .trim();
}

export function splitSpChronologyParagraphs(chronology?: string): string[] {
  const raw = (chronology ?? '').trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n\s*\r?\n/)
    .map((block) =>
      block
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .join(' '),
    )
    .filter(Boolean);
}

export interface BuildSpLegalBasisInput {
  typeCode?: string;
  spLabelOverride?: string;
  violationBasis?: string;
  ruleReference?: string;
  ruleQuote?: string;
}

export function buildSpLegalBasisParagraph(
  input: BuildSpLegalBasisInput,
): string {
  const spLabel = resolveSpHrgaProseLabel(input.typeCode, input.spLabelOverride);
  const basis =
    stripSpAtasPrefix(input.violationBasis) ||
    'pelanggaran ketentuan tata tertib perusahaan';
  const ref = normalizeSpRuleReference(input.ruleReference) || 'Pasal 26';
  const quote = normalizeSpQuoteText(input.ruleQuote);

  const prefix = `Berdasarkan kronologi tersebut, perusahaan menerbitkan ${spLabel} kepada Saudara/i atas ${basis}, sebagaimana mengacu pada **Peraturan Perusahaan ${ref}**`;

  if (!quote) {
    return `${prefix}.`;
  }
  return `${prefix}, yaitu: *“${quote}”*`;
}

export function buildSpValidityParagraph(validityPeriod?: string): string {
  const trimmed = (validityPeriod ?? '').trim();
  const normalized = trimmed.replace(/^selama\s+/i, '').trim();
  const period = normalized || DEFAULT_SP_HRGA_VALIDITY_PERIOD;
  return `Surat Peringatan ini berlaku selama ${period} terhitung mulai tanggal dikeluarkannya Surat Peringatan (SP) ini.`;
}

export function resolveSpGuidanceParagraph(guidanceText?: string): string {
  return (guidanceText ?? '').trim() || DEFAULT_SP_HRGA_GUIDANCE_TEXT;
}
