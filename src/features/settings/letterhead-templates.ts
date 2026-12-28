import { z } from 'zod';

export const LETTERHEAD_TEMPLATE_IDS = [
  'default',
  'kop-surat',
  'logo-kiri',
  'logo-tengah',
  'logo-kiri-alamat',
  'minimalis-teks',
] as const;

export const letterheadTemplateIdSchema = z.enum(LETTERHEAD_TEMPLATE_IDS);
export type LetterheadTemplateId = z.infer<typeof letterheadTemplateIdSchema>;

export type ConcreteLetterheadVariant = Exclude<LetterheadTemplateId, 'default'>;

export interface LetterheadTemplateDefinition {
  id: LetterheadTemplateId;
  label: string;
  shortLabel: string;
  description: string;
  usageHint: string;
  /** Preview image style used in UI cards and selectors. */
  previewKind: ConcreteLetterheadVariant | 'default';
}

export const PMPI_LETTERHEAD_IDENTITY = {
  companyName: 'PT Putra Mandiri Perkasa Indonesia',
  shortCompanyName: 'PT. PMP Indonesia',
  divisionLabel: 'Human Resources & General Affairs',
  addressLine1: 'Komplek Rukan Puri Mutiara, Jl. Griya Utama Blok A19, Sunter Agung',
  addressLine2: 'Tanjung Priok, Jakarta Utara, DKI Jakarta',
  contactLine: 'Telp: (021) 65310892 / 65310893 / 65310894, Fax: (021) 65310895',
  compactAddress: 'Rukan Puri Mutiara Blok A19, Sunter Agung, Jakarta Utara',
  compactContact: 'Telp: (021) 65310892–94 · Fax: (021) 65310895',
} as const;

export const LETTERHEAD_TEMPLATES: ReadonlyArray<LetterheadTemplateDefinition> = [
  {
    id: 'default',
    label: 'Bawaan Dokumen',
    shortLabel: 'Bawaan',
    description:
      'Mengikuti gaya kop asli masing-masing dokumen (kop surat resmi untuk surat HRGA, logo kiri untuk PKWT & formulir).',
    usageHint: 'Otomatis sesuai standar tiap kategori',
    previewKind: 'default',
  },
  {
    id: 'kop-surat',
    label: 'Kop Surat Resmi',
    shortLabel: 'Kop Surat',
    description:
      'Logo penuh PT PMPI lengkap dengan alamat kantor pusat, telepon, dan fax terpusat di bagian atas surat.',
    usageHint: 'Surat resmi, SK, offering, & korespondensi eksternal',
    previewKind: 'kop-surat',
  },
  {
    id: 'logo-kiri',
    label: 'Kop Logo Kiri',
    shortLabel: 'Logo Kiri',
    description:
      'Menampilkan logo ringkas PT PMPI di sisi kiri atas tanpa blok alamat sehingga ruang halaman lebih lega.',
    usageHint: 'PKWT, formulir internal, memo, & lampiran',
    previewKind: 'logo-kiri',
  },
  {
    id: 'logo-tengah',
    label: 'Kop Logo Tengah',
    shortLabel: 'Logo Tengah',
    description:
      'Logo ringkas PT PMPI ditempatkan rata tengah dengan nuansa rapi dan simetris tanpa teks alamat.',
    usageHint: 'Pengumuman internal, sertifikat, & surat singkat',
    previewKind: 'logo-tengah',
  },
  {
    id: 'logo-kiri-alamat',
    label: 'Logo Kiri & Alamat',
    shortLabel: 'Kiri + Alamat',
    description:
      'Logo ringkas di kiri atas berdampingan dengan nama perusahaan, alamat singkat, dan kontak di sisi kanan.',
    usageHint: 'Surat keterangan, kontrak ringkas, & berita acara',
    previewKind: 'logo-kiri-alamat',
  },
  {
    id: 'minimalis-teks',
    label: 'Tipografi Minimalis',
    shortLabel: 'Teks Saja',
    description:
      'Kop berbasis teks nama perusahaan dan alamat kantor tanpa gambar logo untuk tampilan sederhana atau hemat tinta.',
    usageHint: 'Draft, dokumen arsip cepat, & cetak monokrom',
    previewKind: 'minimalis-teks',
  },
] as const;

export function getLetterheadTemplateMeta(
  id: LetterheadTemplateId | string | undefined,
): LetterheadTemplateDefinition {
  const found = LETTERHEAD_TEMPLATES.find((item) => item.id === id);
  return found ?? LETTERHEAD_TEMPLATES[0];
}

export function resolveEffectiveLetterheadVariant(
  templateId: LetterheadTemplateId | undefined,
  documentDefaultVariant: ConcreteLetterheadVariant,
): ConcreteLetterheadVariant {
  if (!templateId || templateId === 'default') {
    return documentDefaultVariant;
  }
  return templateId;
}

export function isValidLetterheadTemplateId(
  value: string,
): value is LetterheadTemplateId {
  return (LETTERHEAD_TEMPLATE_IDS as readonly string[]).includes(value);
}
