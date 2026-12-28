import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../../data/schemas/employee-schema';
import { formatContractPersonName } from '../employees/employee-proper-case';

export type InterviewScoreValue = 'A' | 'B' | 'C' | '';

export type InterviewSectionKey = 'A' | 'B' | 'C' | 'D';

export type InterviewCompensationStatus =
  | 'SESUAI'
  | 'KLARIFIKASI'
  | 'BELUM_SESUAI'
  | '';

export type InterviewHrRecommendation =
  | 'RECOMMENDED'
  | 'CONSIDERED'
  | 'NOT_RECOMMENDED'
  | '';

export type InterviewMethod = 'Tatap Muka' | 'Online' | 'Hybrid';

export interface InterviewCriterionDefinition {
  code: string;
  section: InterviewSectionKey;
  label: string;
}

export interface InterviewCriterionItem {
  code: string;
  section: InterviewSectionKey;
  label: string;
  score: InterviewScoreValue;
  note?: string;
}

export interface InterviewCompensationDefinition {
  code: string;
  label: string;
  placeholder: string;
}

export interface InterviewCompensationItem {
  code: string;
  label: string;
  expectedValue?: string;
  status: InterviewCompensationStatus;
  note?: string;
}

export interface InterviewHandoverItem {
  code: string;
  label: string;
  checked: boolean;
  note?: string;
}

export interface InterviewSectionDefinition {
  key: InterviewSectionKey;
  title: string;
  subtitle: string;
}

export const INTERVIEW_SCORE_OPTIONS: ReadonlyArray<{
  value: Exclude<InterviewScoreValue, ''>;
  shortLabel: string;
  label: string;
  description: string;
}> = [
  {
    value: 'A',
    shortLabel: 'A',
    label: 'Baik / Sesuai',
    description: 'Penjelasan jelas, relevan, dan memenuhi ekspektasi tahap HR.',
  },
  {
    value: 'B',
    shortLabel: 'B',
    label: 'Cukup / Perlu Pendalaman',
    description: 'Memadai secara umum namun perlu konfirmasi lanjutan.',
  },
  {
    value: 'C',
    shortLabel: 'C',
    label: 'Kurang / Belum Sesuai',
    description: 'Belum memenuhi standar posisi atau terdapat kesenjangan signifikan.',
  },
] as const;

export const INTERVIEW_SECTIONS: readonly InterviewSectionDefinition[] = [
  {
    key: 'A',
    title: 'A. Profil & Validasi Riwayat Pengalaman',
    subtitle: 'Kejelasan kronologi kerja, lingkup peran sebelumnya, pencapaian, serta status ketersediaan.',
  },
  {
    key: 'B',
    title: 'B. Motivasi, Pemahaman Peran & Kesesuaian Posisi',
    subtitle: 'Alasan melamar, pemahaman ekspektasi jabatan di PT PMPI, dan keseriusan komitmen bergabung.',
  },
  {
    key: 'C',
    title: 'C. Kompetensi Perilaku, Komunikasi & Koordinasi Kerja',
    subtitle: 'Pola kerja terstruktur, kolaborasi tim/lintas bagian, pemecahan masalah, dan akuntabilitas.',
  },
  {
    key: 'D',
    title: 'D. Sikap Kerja, Integritas & Kecocokan Budaya PT PMPI',
    subtitle: 'Etika komunikasi, keterbukaan, kedisiplinan, kepatuhan SOP, dan kesiapan budaya kerja perusahaan.',
  },
] as const;

export const INTERVIEW_CRITERIA_DEFINITIONS: readonly InterviewCriterionDefinition[] = [
  // A. Profil & Validasi Riwayat Pengalaman (7 poin)
  {
    code: 'a_career_flow',
    section: 'A',
    label: 'Keruntutan penjelasan riwayat pekerjaan dan alur perkembangan karier kandidat',
  },
  {
    code: 'a_tenure_clarity',
    section: 'A',
    label: 'Kejelasan serta kesesuaian periode kerja dan status hubungan kerja sebelumnya',
  },
  {
    code: 'a_leaving_reason',
    section: 'A',
    label: 'Kejujuran, kejelasan, dan kewajaran alasan pindah atau meninggalkan pekerjaan terakhir',
  },
  {
    code: 'a_role_scope',
    section: 'A',
    label: 'Kejelasan lingkup tanggung jawab utama dan alur pelaporan pada jabatan terakhir',
  },
  {
    code: 'a_team_coord',
    section: 'A',
    label: 'Gambaran struktur tim, jumlah rekan/bawahan, atau pola koordinasi kerja yang dijalankan',
  },
  {
    code: 'a_achievements',
    section: 'A',
    label: 'Relevansi pencapaian atau kontribusi kerja nyata yang pernah diraih sebelumnya',
  },
  {
    code: 'a_availability_notice',
    section: 'A',
    label: 'Konsistensi status pekerjaan saat ini dan kejelasan masa pemberitahuan (notice period)',
  },

  // B. Motivasi, Pemahaman Peran & Kesesuaian Posisi (5 poin)
  {
    code: 'b_motivation_fit',
    section: 'B',
    label: 'Kesesuaian alasan melamar posisi target dengan latar belakang pengalaman & tujuan karier',
  },
  {
    code: 'b_role_understanding',
    section: 'B',
    label: 'Pemahaman kandidat terhadap peran, level jabatan, dan ekspektasi posisi yang dilamar',
  },
  {
    code: 'b_org_readiness',
    section: 'B',
    label: 'Kesediaan menjalankan tanggung jawab sesuai struktur organisasi dan arahan atasan',
  },
  {
    code: 'b_career_realism',
    section: 'B',
    label: 'Realisme ekspektasi jenjang karier dan pengembangan diri sejalan dengan kebutuhan perusahaan',
  },
  {
    code: 'b_commitment',
    section: 'B',
    label: 'Keseriusan minat dan komitmen jangka panjang untuk bergabung bersama PT PMPI',
  },

  // C. Kompetensi Perilaku, Komunikasi & Koordinasi Kerja (7 poin)
  {
    code: 'c_work_planning',
    section: 'C',
    label: 'Kemampuan menyusun prioritas, merapikan alur kerja, atau mengoordinasikan tugas tim',
  },
  {
    code: 'c_assertiveness',
    section: 'C',
    label: 'Sikap profesional, asertif, dan bijak saat berinteraksi dengan rekan kerja maupun atasan',
  },
  {
    code: 'c_conflict_handling',
    section: 'C',
    label: 'Cara menangani perbedaan pendapat, keluhan, atau konflik kerja secara konstruktif',
  },
  {
    code: 'c_performance_discipline',
    section: 'C',
    label: 'Pendekatan terhadap kedisiplinan target kerja, evaluasi kinerja, dan perbaikan hasil',
  },
  {
    code: 'c_cross_coord',
    section: 'C',
    label: 'Kemampuan komunikasi dan koordinasi lintas fungsi/departemen dalam operasional harian',
  },
  {
    code: 'c_problem_solving',
    section: 'C',
    label: 'Inisiatif dan pola penyelesaian masalah kerja berdasarkan contoh pengalaman konkret',
  },
  {
    code: 'c_accountability',
    section: 'C',
    label: 'Sikap bertanggung jawab, konsisten, dan kemauan menerima umpan balik evaluasi',
  },

  // D. Sikap Kerja, Integritas & Kecocokan Budaya PT PMPI (6 poin)
  {
    code: 'd_comm_style',
    section: 'D',
    label: 'Kejelasan, kesopanan, dan efektivitas gaya berkomunikasi selama proses interview HR',
  },
  {
    code: 'd_openness_honesty',
    section: 'D',
    label: 'Keterbukaan menjawab pertanyaan serta konsistensi informasi antara CV dan penjelasan lisan',
  },
  {
    code: 'd_punctuality_prep',
    section: 'D',
    label: 'Ketepatan waktu hadir, kerapian penampilan profesional, dan kesiapan mengikuti interview',
  },
  {
    code: 'd_sop_compliance',
    section: 'D',
    label: 'Orientasi pada ketelitian, ketertiban administrasi, dan kepatuhan terhadap SOP perusahaan',
  },
  {
    code: 'd_culture_adaptability',
    section: 'D',
    label: 'Kesiapan beradaptasi dengan ritme operasional dan budaya kerja sama tim PT PMPI',
  },
  {
    code: 'd_integrity_resilience',
    section: 'D',
    label: 'Integritas pribadi, etika kerja, dan ketahanan menghadapi tekanan atau dinamika tugas',
  },
] as const;

export const INTERVIEW_COMPENSATION_DEFINITIONS: readonly InterviewCompensationDefinition[] = [
  {
    code: 'comp_last_salary',
    label: 'Gaji / THP Terakhir',
    placeholder: 'Mis. Rp 6.000.000 (lampirkan slip jika ada)',
  },
  {
    code: 'comp_expected_salary',
    label: 'Ekspektasi Gaji',
    placeholder: 'Mis. Rp 6.500.000 – Rp 7.000.000',
  },
  {
    code: 'comp_benefit',
    label: 'Fasilitas / Benefit Diharapkan',
    placeholder: 'Mis. BPJS TK & Kesehatan, tunjangan transport/makan',
  },
  {
    code: 'comp_notice_period',
    label: 'Notice Period / Masa Pemberitahuan',
    placeholder: 'Mis. 1 bulan / siap langsung bergabung',
  },
  {
    code: 'comp_join_date',
    label: 'Perkiraan Tanggal Mulai Bekerja',
    placeholder: 'Mis. Awal bulan depan / H+14 setelah offering',
  },
  {
    code: 'comp_work_arrangement',
    label: 'Kesiapan Lokasi & Hari Kerja (Senin–Sabtu)',
    placeholder: 'Mis. Bersedia penempatan Sunter / gudang terkait',
  },
] as const;

export const INTERVIEW_COMPENSATION_STATUS_OPTIONS: ReadonlyArray<{
  value: Exclude<InterviewCompensationStatus, ''>;
  label: string;
}> = [
  { value: 'SESUAI', label: 'Sesuai / Terkonfirmasi' },
  { value: 'KLARIFIKASI', label: 'Perlu Klarifikasi / Negosiasi' },
  { value: 'BELUM_SESUAI', label: 'Belum Sesuai Anggaran' },
] as const;

export const INTERVIEW_HANDOVER_DEFAULTS: ReadonlyArray<{
  code: string;
  label: string;
}> = [
  {
    code: 'ho_core_competency',
    label: 'Validasi kedalaman kompetensi inti dan pengalaman kerja relevan untuk posisi dilamar',
  },
  {
    code: 'ho_achievement_verify',
    label: 'Konfirmasi pencapaian kerja serta kontribusi terukur pada jabatan sebelumnya',
  },
  {
    code: 'ho_workflow_sop',
    label: 'Pendalaman pemahaman alur kerja harian, pelaporan, dan kepatuhan terhadap SOP unit',
  },
  {
    code: 'ho_tools_system',
    label: 'Konfirmasi penguasaan perangkat kerja, administrasi, atau sistem pendukung operasional',
  },
  {
    code: 'ho_kpi_target',
    label: 'Penyelarasan ekspektasi target kerja, KPI, dan standar output bersama atasan departemen',
  },
  {
    code: 'ho_team_dynamics',
    label: 'Kecocokan ritme kerja kandidat dengan dinamika tim serta pola supervisi di departemen',
  },
] as const;

export const INTERVIEW_RECOMMENDATION_OPTIONS: ReadonlyArray<{
  value: Exclude<InterviewHrRecommendation, ''>;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    value: 'RECOMMENDED',
    label: 'Direkomendasikan lanjut ke Interview User / Manajemen',
    shortLabel: 'Direkomendasikan Lanjut',
    description:
      'Profil, sikap kerja, motivasi, dan keselarasan HR kandidat dinilai sesuai untuk tahap User.',
  },
  {
    value: 'CONSIDERED',
    label: 'Dipertimbangkan — perlu klarifikasi HR terlebih dahulu',
    shortLabel: 'Dipertimbangkan (Perlu Klarifikasi)',
    description:
      'Terdapat poin kompensasi, jadwal, atau validasi pengalaman yang perlu dikonfirmasi ulang.',
  },
  {
    value: 'NOT_RECOMMENDED',
    label: 'Tidak direkomendasikan untuk dilanjutkan',
    shortLabel: 'Tidak Direkomendasikan',
    description:
      'Kandidat belum memenuhi kriteria dasar HR atau ekspektasi tidak selaras dengan kebutuhan PT PMPI.',
  },
] as const;

export const INTERVIEW_METHOD_OPTIONS: readonly InterviewMethod[] = [
  'Tatap Muka',
  'Online',
  'Hybrid',
] as const;

export function buildDefaultInterviewCriteriaItems(): InterviewCriterionItem[] {
  return INTERVIEW_CRITERIA_DEFINITIONS.map((def) => ({
    code: def.code,
    section: def.section,
    label: def.label,
    score: '',
    note: '',
  }));
}

export function normalizeInterviewScoreValue(
  raw?: string | null,
): InterviewScoreValue {
  const token = String(raw ?? '').trim().toUpperCase();
  if (token === 'A' || token === '3') return 'A';
  if (token === 'B' || token === '2') return 'B';
  if (token === 'C' || token === '1') return 'C';
  return '';
}

export function mergeInterviewCriteriaItems(
  existing?: readonly Partial<InterviewCriterionItem>[] | null,
): InterviewCriterionItem[] {
  const byCode = new Map<string, Partial<InterviewCriterionItem>>();
  for (const row of existing ?? []) {
    if (row.code) {
      byCode.set(row.code, row);
    }
  }

  return INTERVIEW_CRITERIA_DEFINITIONS.map((def) => {
    const matched = byCode.get(def.code);
    return {
      code: def.code,
      section: def.section,
      label: def.label,
      score: normalizeInterviewScoreValue(matched?.score),
      note: matched?.note ?? '',
    };
  });
}

export function buildDefaultInterviewCompensationItems(): InterviewCompensationItem[] {
  return INTERVIEW_COMPENSATION_DEFINITIONS.map((def) => ({
    code: def.code,
    label: def.label,
    expectedValue: '',
    status: '',
    note: '',
  }));
}

export function mergeInterviewCompensationItems(
  existing?: readonly Partial<InterviewCompensationItem>[] | null,
): InterviewCompensationItem[] {
  const byCode = new Map<string, Partial<InterviewCompensationItem>>();
  for (const row of existing ?? []) {
    if (row.code) {
      byCode.set(row.code, row);
    }
  }

  return INTERVIEW_COMPENSATION_DEFINITIONS.map((def) => {
    const matched = byCode.get(def.code);
    const rawStatus = matched?.status;
    const status: InterviewCompensationStatus =
      rawStatus === 'SESUAI' ||
      rawStatus === 'KLARIFIKASI' ||
      rawStatus === 'BELUM_SESUAI'
        ? rawStatus
        : '';
    return {
      code: def.code,
      label: def.label,
      expectedValue: matched?.expectedValue ?? '',
      status,
      note: matched?.note ?? '',
    };
  });
}

export function buildDefaultInterviewHandoverItems(): InterviewHandoverItem[] {
  return INTERVIEW_HANDOVER_DEFAULTS.map((def) => ({
    code: def.code,
    label: def.label,
    checked: true,
    note: '',
  }));
}

export function mergeInterviewHandoverItems(
  existing?: readonly Partial<InterviewHandoverItem>[] | null,
): InterviewHandoverItem[] {
  if (!existing || existing.length === 0) {
    return buildDefaultInterviewHandoverItems();
  }

  const normalized: InterviewHandoverItem[] = [];
  const seen = new Set<string>();

  for (const raw of existing) {
    const code = raw.code?.trim();
    const label = raw.label?.trim();
    if (!code || !label || seen.has(code)) continue;
    seen.add(code);
    normalized.push({
      code,
      label,
      checked: Boolean(raw.checked),
      note: raw.note ?? '',
    });
  }

  return normalized.length > 0 ? normalized : buildDefaultInterviewHandoverItems();
}

export interface InterviewScoreSummary {
  totalCount: number;
  answeredCount: number;
  countA: number;
  countB: number;
  countC: number;
}

export function calculateInterviewScoreSummary(
  items: readonly Pick<InterviewCriterionItem, 'score'>[],
): InterviewScoreSummary {
  let countA = 0;
  let countB = 0;
  let countC = 0;

  for (const item of items) {
    const normalized = normalizeInterviewScoreValue(item.score);
    if (normalized === 'A') {
      countA += 1;
    } else if (normalized === 'B') {
      countB += 1;
    } else if (normalized === 'C') {
      countC += 1;
    }
  }

  const answeredCount = countA + countB + countC;

  return {
    totalCount: items.length,
    answeredCount,
    countA,
    countB,
    countC,
  };
}

export function formatInterviewRecommendationLabel(
  recommendation?: InterviewHrRecommendation | null,
  short = false,
): string {
  const matched = INTERVIEW_RECOMMENDATION_OPTIONS.find(
    (opt) => opt.value === recommendation,
  );
  if (!matched) return 'Belum ditentukan';
  return short ? matched.shortLabel : matched.label;
}

export function formatInterviewCompensationStatusLabel(
  status?: InterviewCompensationStatus | null,
): string {
  const matched = INTERVIEW_COMPENSATION_STATUS_OPTIONS.find(
    (opt) => opt.value === status,
  );
  return matched ? matched.label : 'Belum dikonfirmasi';
}

export interface InterviewPejabatOption {
  id: string;
  name: string;
  employeeCode: string;
  position: string;
  department: string;
  label: string;
}

function isHrOrLeadershipPejabat(
  emp: Pick<EmployeeRecord, 'department' | 'position'>,
): boolean {
  const dept = emp.department.trim().toLocaleLowerCase('id-ID');
  const pos = emp.position.trim().toLocaleLowerCase('id-ID');
  return (
    dept.includes('hr') ||
    dept.includes('personalia') ||
    dept.includes('direksi') ||
    pos.includes('hr') ||
    pos.includes('personal') ||
    pos.includes('rekrutmen') ||
    pos.includes('recruit') ||
    pos.includes('direktur') ||
    pos.includes('manager') ||
    pos.includes('spv') ||
    pos.includes('supervisor')
  );
}

export function buildInterviewPejabatOptions(
  employees: readonly EmployeeRecord[],
): InterviewPejabatOption[] {
  const active = employees.filter(isEmployeeActive);
  const sorted = [...active].sort((a, b) => {
    const aPriority = isHrOrLeadershipPejabat(a) ? 0 : 1;
    const bPriority = isHrOrLeadershipPejabat(b) ? 0 : 1;
    if (aPriority !== bPriority) return aPriority - bPriority;
    return a.fullName.localeCompare(b.fullName, 'id-ID', { sensitivity: 'base' });
  });

  const nameCounts = new Map<string, number>();
  for (const emp of sorted) {
    const key = emp.fullName.trim().toLocaleLowerCase('id-ID');
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }

  return sorted.map((emp) => {
    const cleanName = formatContractPersonName(emp.fullName);
    const position = emp.position.trim();
    const department = emp.department.trim();
    const key = cleanName.toLocaleLowerCase('id-ID');
    const isDuplicate = (nameCounts.get(key) ?? 0) > 1;
    const tag = emp.employeeCode.trim() || emp.nationalId.trim();
    const roleSuffix = [position, department].filter(Boolean).join(' · ');
    const nameWithTag = isDuplicate && tag ? `${cleanName} (${tag})` : cleanName;

    return {
      id: emp.id,
      name: cleanName,
      employeeCode: emp.employeeCode.trim(),
      position,
      department,
      label: roleSuffix ? `${nameWithTag} — ${roleSuffix}` : nameWithTag,
    };
  });
}

export function findMatchingPejabatOptionId(
  options: readonly InterviewPejabatOption[],
  name?: string | null,
): string {
  const target = (name ?? '').trim().toLocaleLowerCase('id-ID');
  if (!target) return '';
  return options.find((opt) => opt.name.toLocaleLowerCase('id-ID') === target)?.id ?? '';
}
