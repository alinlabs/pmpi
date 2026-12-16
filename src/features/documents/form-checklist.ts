export interface FormChecklistDefinitionItem {
  code: string;
  label: string;
}

export interface FormChecklistItem {
  code: string;
  label: string;
  checked: boolean;
  note?: string;
}

export const FORM_CHECKLIST_ITEMS: readonly FormChecklistDefinitionItem[] = [
  { code: 'surat_lamaran_kerja', label: 'Surat Lamaran Kerja' },
  { code: 'cv_daftar_riwayat_hidup', label: 'CV (Curriculum Vitae)' },
  { code: 'ijazah_pendidikan_terakhir', label: 'Ijazah Terakhir' },
  { code: 'transkrip_nilai', label: 'Transkrip Nilai' },
  { code: 'ktp', label: 'KTP' },
  { code: 'npwp', label: 'NPWP' },
  { code: 'kartu_keluarga', label: 'Kartu Keluarga' },
  { code: 'rekening_bank_mandiri', label: 'Rekening Mandiri' },
  { code: 'kartu_bpjs_tk', label: 'Kartu BPJS TK' },
  { code: 'kartu_bpjs_kesehatan', label: 'Kartu BPJS Kesehatan' },
  { code: 'sertifikasi_pelatihan', label: 'Sertifikasi Pelatihan' },
  { code: 'sertifikasi_keahlian', label: 'Sertifikasi Keahlian' },
  { code: 'surat_pengalaman_kerja', label: 'Surat Pengalaman Kerja' },
] as const;

export function buildDefaultFormChecklistItems(): FormChecklistItem[] {
  return FORM_CHECKLIST_ITEMS.map((item) => ({
    code: item.code,
    label: item.label,
    checked: false,
    note: '',
  }));
}

export function mergeFormChecklistItems(
  existing?: readonly Partial<FormChecklistItem>[] | null,
): FormChecklistItem[] {
  const byCode = new Map<string, Partial<FormChecklistItem>>();
  for (const row of existing ?? []) {
    if (row.code) {
      byCode.set(row.code, row);
    }
  }

  return FORM_CHECKLIST_ITEMS.map((def) => {
    const matched = byCode.get(def.code);
    return {
      code: def.code,
      label: def.label,
      checked: Boolean(matched?.checked),
      note: matched?.note ?? '',
    };
  });
}

export function countCheckedFormChecklistItems(
  items: readonly FormChecklistItem[],
): { checkedCount: number; totalCount: number } {
  const totalCount = items.length;
  const checkedCount = items.reduce((acc, item) => (item.checked ? acc + 1 : acc), 0);
  return { checkedCount, totalCount };
}

export function summarizeFormChecklistItems(
  items: readonly FormChecklistItem[],
): string {
  const { checkedCount, totalCount } = countCheckedFormChecklistItems(items);
  return `${checkedCount} / ${totalCount} dokumen lengkap`;
}
