import { describe, expect, it } from 'vitest';
import rawSubmissionTypes from '../json/submission-types.json';
import { submissionTypeCatalogSchema } from '../schemas/submission-type-schema';

describe('submission-types.json', () => {
  it('lolos validasi schema Zod dengan 2 kategori utama (Dokumen HRGA & Dokumen Umum) dan 30 jenis dokumen unik', () => {
    const parsed = submissionTypeCatalogSchema.parse(rawSubmissionTypes);

    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.items).toHaveLength(30);

    const hrgaItems = parsed.items.filter((item) => item.group === 'hrga');
    const umumItems = parsed.items.filter((item) => item.group === 'umum');

    expect(hrgaItems.map((item) => item.label)).toEqual([
      'Surat PKWT',
      'Surat Offering',
      'Pakta Integritas',
      'Perjanjian Kerahasiaan',
      'PB Kompensasi',
      'Surat PHK',
      'SK Kerja',
      'Surat Referensi',
      'Surat Teguran',
      'Surat Peringatan',
      'Surat Umum',
      'Surat Internal Memo',
      'Surat Pemberitahuan',
      'Form Checklist',
      'Form Checklist Hasil Interview',
      'Checklist Daily',
      'Notulensi & Berita Acara',
      'Daily Report',
    ]);

    expect(umumItems.map((item) => item.label)).toEqual([
      'Permohonan Cuti',
      'Izin Masuk Terlambat',
      'Izin Keluar',
      'Izin Sakit',
      'Izin Tidak Masuk Kerja',
      'Pengajuan Tali Asih',
      'Karyawan Lupa Tidak Absen',
      'Dispensasi Karyawan',
      'Surat Perintah',
      'Permohonan Tenaga Kerja',
      'Pengajuan Mutasi Demosi',
      'Permintaan Surat Peringatan',
    ]);
  });

  it('memuat prefix unik dan subtipe aktif untuk setiap jenis dokumen', () => {
    const parsed = submissionTypeCatalogSchema.parse(rawSubmissionTypes);
    const prefixes = parsed.items.map((item) => item.documentPrefix);
    expect(new Set(prefixes).size).toBe(30);

    for (const item of parsed.items) {
      expect(item.subtypes.some((subtype) => subtype.active)).toBe(true);
      for (const rawSubtype of item.subtypes as Record<string, unknown>[]) {
        expect(rawSubtype).not.toHaveProperty('maxDays');
        expect(rawSubtype).not.toHaveProperty('quota');
      }
    }

    const offering = parsed.items.find((item) => item.category === 'surat-offering');
    expect(offering?.subtypes.filter((s) => s.active).map((s) => s.code)).toEqual([
      'OFFERING_PKWT',
    ]);
  });

  it('menolak kategori atau kode subtipe duplikat', () => {
    const duplicateCategory = {
      ...rawSubmissionTypes,
      items: [rawSubmissionTypes.items[0], rawSubmissionTypes.items[0]],
    };
    expect(submissionTypeCatalogSchema.safeParse(duplicateCategory).success).toBe(false);

    const firstCat = rawSubmissionTypes.items[0];
    const duplicateSubtype = {
      ...rawSubmissionTypes,
      items: [
        {
          ...firstCat,
          subtypes: [firstCat.subtypes[0], firstCat.subtypes[0]],
        },
        ...rawSubmissionTypes.items.slice(1),
      ],
    };
    expect(submissionTypeCatalogSchema.safeParse(duplicateSubtype).success).toBe(false);
  });
});
