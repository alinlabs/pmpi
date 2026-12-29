import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';

export const SHORT_DOCUMENT_DESCRIPTIONS: Record<SubmissionCategory, string> = {
  // Dokumen HRGA
  'surat-pkwt': 'Perjanjian kerja waktu tertentu & tidak tertentu.',
  'surat-offering': 'Penawaran kerja resmi kandidat.',
  'pakta-integritas': 'Komitmen etika dan kerahasiaan.',
  'perjanjian-kerahasiaan': 'Perjanjian kerahasiaan data (NDA).',
  'pb-kompensasi': 'Penyelesaian uang kompensasi PKWT.',
  'surat-phk': 'Pemutusan hubungan kerja resmi.',
  'pb-pengakhiran': 'Perjanjian bersama pengakhiran kerja (Pasal 1–4).',
  'risalah-bipartite': 'Risalah perundingan bipartit dan daftar hadir.',
  'sk-kerja': 'Keterangan status aktif bekerja.',
  'surat-referensi': 'Referensi kerja dan paklaring.',
  'surat-teguran': 'Teguran disiplin bertempo HRGA.',
  'surat-peringatan-hrga': 'Penerbitan resmi SP 1, 2, atau 3.',
  'surat-umum': 'Surat resmi umum format manual.',
  'internal-memo': 'Memo sebaran internal perusahaan.',
  'surat-pemberitahuan': 'Info libur dan pemberitahuan internal.',
  'form-checklist': 'Verifikasi kelengkapan berkas karyawan.',
  'checklist-interview': 'Evaluasi hasil interview kandidat.',
  'checklist-daily': 'Checklist harian operasional HRD.',
  notulensi: 'Catatan rapat dan berita acara.',
  'daily-report': 'Laporan aktivitas harian HRD.',

  // Dokumen Umum
  'permohonan-cuti': 'Cuti tahunan dan izin karyawan.',
  'izin-masuk-terlambat': 'Izin datang melewati jam kerja.',
  'izin-keluar': 'Izin keluar sementara atau dinas.',
  'izin-sakit': 'Izin tidak masuk karena sakit.',
  'izin-tidak-masuk-kerja': 'Izin absen 1 hari alasan manual.',
  'pengajuan-tali-asih': 'Pengajuan bantuan sosial karyawan.',
  'lupa-absen': 'Klarifikasi lupa absensi harian.',
  'dispensasi-karyawan': 'Dispensasi kehadiran kurang 1 hari.',
  'surat-perintah': 'Perintah lembur atau tugas luar.',
  'permohonan-tenaga-kerja': 'Pengajuan rekrutmen karyawan baru.',
  'mutasi-demosi': 'Usulan mutasi, rotasi, atau demosi.',
  'surat-peringatan': 'Permintaan penerbitan SP 1–3.',
  'surat-pengunduran-diri': 'Surat pengunduran diri tanpa kop surat.',
};

export function getShortDocumentDescription(
  category: SubmissionCategory,
  fallback: string,
): string {
  return SHORT_DOCUMENT_DESCRIPTIONS[category] ?? fallback;
}
