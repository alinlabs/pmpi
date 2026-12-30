import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';

export const CATEGORY_DOCUMENT_PREFIX: Record<SubmissionCategory, string> = {
  // Dokumen HRGA
  'surat-pkwt': 'PMPI-PKWT',
  'surat-offering': 'PMPI-OFF',
  'pakta-integritas': 'PMPI-PAKTA',
  'perjanjian-kerahasiaan': 'PMPI-NDA',
  'pb-kompensasi': 'PMPI-PBK',
  'surat-phk': 'PMPI-PHK',
  'pb-pengakhiran': 'PMPI-PBP',
  'risalah-bipartite': 'PMPI-RBT',
  'sk-kerja': 'PMPI-SKK',
  'surat-referensi': 'PMPI-REF',
  'surat-teguran': 'PMPI-STG',
  'surat-peringatan-hrga': 'PMPI-SPH',
  'surat-umum': 'PMPI-UM',
  'internal-memo': 'PMPI-MEMO',
  'surat-pemberitahuan': 'PMPI-PBT',
  'form-checklist': 'PMPI-FCL',
  'checklist-interview': 'PMPI-INT',
  'checklist-daily': 'PMPI-CLD',
  notulensi: 'PMPI-NTL',
  'daily-report': 'PMPI-DLR',
  // Dokumen Umum
  'permohonan-cuti': 'PMPI-CUTI',
  'izin-masuk-terlambat': 'PMPI-IMT',
  'izin-keluar': 'PMPI-IKL',
  'izin-sakit': 'PMPI-SKT',
  'izin-tidak-masuk-kerja': 'PMPI-ITMK',
  'pengajuan-tali-asih': 'PMPI-TLA',
  'lupa-absen': 'PMPI-LPA',
  'dispensasi-karyawan': 'PMPI-DSP',
  'surat-perintah': 'PMPI-SPT',
  'permohonan-tenaga-kerja': 'PMPI-PTK',
  'mutasi-demosi': 'PMPI-MTD',
  'surat-peringatan': 'PMPI-SP',
  'surat-pengunduran-diri': 'PMPI-RES',
};

/**
 * Generates a readable local reference number per document category saved in this browser.
 * Note: This number is NOT globally unique across devices/employees.
 */
export function generateLocalDocumentNumber(
  prefix: string,
  requestDate: string,
  existingDocumentNumbers: readonly string[],
): string {
  const dateToken = requestDate.replaceAll('-', '');
  const base = `${prefix}-${dateToken}`;

  const usedSuffixes = new Set<number>();
  for (const docNo of existingDocumentNumbers) {
    if (docNo.startsWith(`${base}-`)) {
      const tail = docNo.slice(base.length + 1);
      if (/^\d+$/.test(tail)) {
        usedSuffixes.add(Number(tail));
      }
    }
  }

  let seq = 1;
  while (usedSuffixes.has(seq)) {
    seq += 1;
  }

  return `${base}-${String(seq).padStart(3, '0')}`;
}
