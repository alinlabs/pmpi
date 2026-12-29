import { formatDateOnlyId, parseDateOnly } from '../../lib/date-only';

export type NotulensiSubtypeCode =
  | 'NOTULENSI_RAPAT'
  | 'BERITA_ACARA_KEJADIAN'
  | 'BERITA_ACARA_KLARIFIKASI'
  | 'BERITA_ACARA_UMUM';

export type NotulensiAttendanceStatus =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'IZIN'
  | 'TIDAK_HADIR';

export type NotulensiActionStatus = 'BELUM' | 'PROSES' | 'SELESAI';

export type NotulensiMeetingMedia =
  | 'Tatap Muka'
  | 'Online'
  | 'Hybrid'
  | 'Lapangan';

export interface NotulensiParticipantItem {
  id: string;
  name: string;
  position?: string;
  department?: string;
  role?: string;
  attendanceStatus: NotulensiAttendanceStatus;
}

export interface NotulensiDiscussionItem {
  id: string;
  topic: string;
  notes: string;
  decision?: string;
  speaker?: string;
}

export interface NotulensiActionItem {
  id: string;
  task: string;
  pic: string;
  dueDate?: string;
  status: NotulensiActionStatus;
  note?: string;
}

export interface NotulensiContextualLabels {
  isBeritaAcara: boolean;
  pdfTitle: string;
  pdfSubtitle: string;
  subtypeShortLabel: string;
  titleLabel: string;
  titlePlaceholder: string;
  dateLabel: string;
  locationLabel: string;
  locationPlaceholder: string;
  chairpersonLabel: string;
  chairpersonPlaceholder: string;
  backgroundLabel: string;
  backgroundPlaceholder: string;
  participantsSectionTitle: string;
  participantsSectionHint: string;
  discussionSectionTitle: string;
  discussionSectionHint: string;
  topicLabel: string;
  topicPlaceholder: string;
  speakerLabel: string;
  speakerPlaceholder: string;
  notesLabel: string;
  notesPlaceholder: string;
  decisionLabel: string;
  decisionPlaceholder: string;
  conclusionLabel: string;
  conclusionPlaceholder: string;
  closingStatement: string;
}

export interface NotulensiSummary {
  totalParticipants: number;
  hadirCount: number;
  terlambatCount: number;
  izinCount: number;
  tidakHadirCount: number;
  totalDiscussions: number;
  totalDecisions: number;
  totalActions: number;
  actionBelumCount: number;
  actionProsesCount: number;
  actionSelesaiCount: number;
}

export const NOTULENSI_MEDIA_OPTIONS: readonly NotulensiMeetingMedia[] = [
  'Tatap Muka',
  'Online',
  'Hybrid',
  'Lapangan',
];

export const NOTULENSI_ATTENDANCE_OPTIONS: ReadonlyArray<{
  value: NotulensiAttendanceStatus;
  label: string;
}> = [
  { value: 'HADIR', label: 'Hadir' },
  { value: 'TERLAMBAT', label: 'Terlambat' },
  { value: 'IZIN', label: 'Izin' },
  { value: 'TIDAK_HADIR', label: 'Tidak Hadir' },
];

export const NOTULENSI_ACTION_STATUS_OPTIONS: ReadonlyArray<{
  value: NotulensiActionStatus;
  label: string;
}> = [
  { value: 'BELUM', label: 'Belum' },
  { value: 'PROSES', label: 'Proses' },
  { value: 'SELESAI', label: 'Selesai' },
];

export const NOTULENSI_ROLE_SUGGESTIONS = [
  'Pimpinan Rapat',
  'Notulis',
  'Peserta',
  'Narasumber',
  'Pelapor',
  'Terklarifikasi',
  'Saksi',
  'Moderator',
  'Pendamping HRGA',
] as const;

const WEEKDAY_NAMES_ID = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
] as const;

let localItemSequence = 0;

function nextLocalItemId(prefix: string): string {
  localItemSequence += 1;
  return `${prefix}_${Date.now().toString(36)}_${localItemSequence.toString(36)}`;
}

export function isBeritaAcaraSubtype(typeCode?: string | null): boolean {
  return (
    typeCode === 'BERITA_ACARA_KEJADIAN' ||
    typeCode === 'BERITA_ACARA_KLARIFIKASI' ||
    typeCode === 'BERITA_ACARA_UMUM'
  );
}

export function getNotulensiLabels(typeCode?: string | null): NotulensiContextualLabels {
  switch (typeCode) {
    case 'BERITA_ACARA_KEJADIAN':
      return {
        isBeritaAcara: true,
        pdfTitle: 'BERITA ACARA KEJADIAN',
        pdfSubtitle: 'Catatan Resmi Kronologi & Penanganan Insiden / Kejadian',
        subtypeShortLabel: 'Berita Acara Kejadian',
        titleLabel: 'Judul / Perihal Kejadian',
        titlePlaceholder: 'Contoh: Berita Acara Keterlambatan Pengiriman / Kerusakan Aset Gudang',
        dateLabel: 'Tanggal Kejadian / Pencatatan',
        locationLabel: 'Lokasi Kejadian',
        locationPlaceholder: 'Contoh: Area Gudang Belakang / Ruang Produksi Lantai 2',
        chairpersonLabel: 'Penanggung Jawab / Pemeriksa',
        chairpersonPlaceholder: 'Contoh: Supervisor Operasional / HRGA SPV',
        backgroundLabel: 'Latar Belakang / Ringkasan Awal Kejadian',
        backgroundPlaceholder:
          'Uraikan secara singkat dasar dibuatnya berita acara, konteks situasi, atau laporan awal yang diterima...',
        participantsSectionTitle: 'Pihak Terlibat & Saksi',
        participantsSectionHint:
          'Catat nama pelapor, pihak terkait, saksi, dan perwakilan HRGA yang hadir saat pencatatan.',
        discussionSectionTitle: 'Kronologi / Uraian Kejadian',
        discussionSectionHint:
          'Susun urutan kejadian berdasarkan waktu atau tahapan beserta temuan/fakta dan penanganan awal.',
        topicLabel: 'Waktu / Tahap Kejadian',
        topicPlaceholder: 'Contoh: 09.15 WIB — Penemuan Awal / Tahap Verifikasi',
        speakerLabel: 'Pihak / Saksi Terkait',
        speakerPlaceholder: 'Nama karyawan / saksi (opsional)',
        notesLabel: 'Uraian Fakta / Kronologi',
        notesPlaceholder:
          'Tuliskan fakta kejadian secara objektif, siapa yang terlibat, apa yang terjadi, dan dampaknya...',
        decisionLabel: 'Penanganan Awal / Catatan Verifikasi',
        decisionPlaceholder: 'Tindakan langsung yang diambil atau catatan khusus (opsional)',
        conclusionLabel: 'Kesimpulan / Pernyataan Penutup',
        conclusionPlaceholder:
          'Ringkasan hasil pemeriksaan, kesepakatan para pihak, atau dasar eskalasi lanjutan...',
        closingStatement:
          'Demikian Berita Acara Kejadian ini dibuat dengan sebenarnya sesuai fakta yang diketahui untuk dipergunakan sebagaimana mestinya.',
      };
    case 'BERITA_ACARA_KLARIFIKASI':
      return {
        isBeritaAcara: true,
        pdfTitle: 'BERITA ACARA KLARIFIKASI',
        pdfSubtitle: 'Catatan Resmi Klarifikasi, Mediasi, atau Pembinaan Karyawan',
        subtypeShortLabel: 'Berita Acara Klarifikasi',
        titleLabel: 'Judul / Perihal Klarifikasi',
        titlePlaceholder: 'Contoh: Klarifikasi Ketidakhadiran Tanpa Keterangan / Evaluasi Kinerja',
        dateLabel: 'Tanggal Klarifikasi',
        locationLabel: 'Ruang / Lokasi Pertemuan',
        locationPlaceholder: 'Contoh: Ruang Meeting HRGA / Online (Google Meet)',
        chairpersonLabel: 'Pimpinan Klarifikasi / Moderator',
        chairpersonPlaceholder: 'Contoh: HRGA SPV / Dept. Head',
        backgroundLabel: 'Dasar / Latar Belakang Klarifikasi',
        backgroundPlaceholder:
          'Tuliskan rujukan kejadian, data absensi, laporan atasan, atau alasan dilaksanakannya sesi klarifikasi...',
        participantsSectionTitle: 'Pihak Hadir (Terklarifikasi, Atasan & Saksi)',
        participantsSectionHint:
          'Cantumkan karyawan yang diklarifikasi, atasan terkait, perwakilan HRGA, dan saksi bila ada.',
        discussionSectionTitle: 'Poin Klarifikasi & Keterangan',
        discussionSectionHint:
          'Catat pertanyaan/isu yang dibahas, tanggapan atau keterangan pihak terkait, serta hasil kesepakatan.',
        topicLabel: 'Poin / Isu Klarifikasi',
        topicPlaceholder: 'Contoh: Konfirmasi Absensi Tanggal 12–13 Desember',
        speakerLabel: 'Pihak Memberi Keterangan',
        speakerPlaceholder: 'Nama pihak terkait (opsional)',
        notesLabel: 'Uraian Keterangan / Tanggapan',
        notesPlaceholder:
          'Tuliskan penjelasan, alasan, bukti yang disampaikan, dan tanggapan selama sesi klarifikasi...',
        decisionLabel: 'Hasil / Kesepakatan / Komitmen',
        decisionPlaceholder: 'Komitmen perbaikan, arahan pembinaan, atau status lanjutan (opsional)',
        conclusionLabel: 'Kesimpulan & Pernyataan Penutup',
        conclusionPlaceholder:
          'Ringkas hasil akhir klarifikasi serta keputusan atau kesepakatan yang disetujui para pihak...',
        closingStatement:
          'Demikian Berita Acara Klarifikasi ini dibuat dengan sebenarnya berdasarkan keterangan para pihak tanpa paksaan dari pihak mana pun.',
      };
    case 'BERITA_ACARA_UMUM':
      return {
        isBeritaAcara: true,
        pdfTitle: 'BERITA ACARA',
        pdfSubtitle: 'Dokumentasi Resmi Serah Terima, Pemeriksaan, atau Catatan Khusus',
        subtypeShortLabel: 'Berita Acara Khusus',
        titleLabel: 'Judul / Perihal Berita Acara',
        titlePlaceholder: 'Contoh: Berita Acara Serah Terima Inventaris / Pemusnahan Arsip',
        dateLabel: 'Tanggal Pelaksanaan',
        locationLabel: 'Lokasi Pelaksanaan',
        locationPlaceholder: 'Contoh: Kantor Pusat PT PMPI / Ruang HRGA',
        chairpersonLabel: 'Penanggung Jawab / Pimpinan',
        chairpersonPlaceholder: 'Contoh: HRGA SPV',
        backgroundLabel: 'Dasar / Tujuan Pelaksanaan',
        backgroundPlaceholder:
          'Jelaskan maksud, tujuan, atau rujukan surat/kegiatan yang mendasari berita acara ini...',
        participantsSectionTitle: 'Daftar Pihak Terkait / Saksi',
        participantsSectionHint:
          'Catat seluruh pihak yang hadir, menyerahkan, menerima, atau menyaksikan pelaksanaan.',
        discussionSectionTitle: 'Rincian Pelaksanaan / Catatan',
        discussionSectionHint:
          'Uraikan poin-poin pelaksanaan, kondisi objek/dokumen, atau catatan penting lainnya.',
        topicLabel: 'Poin / Item Pelaksanaan',
        topicPlaceholder: 'Contoh: Pemeriksaan Kelengkapan Dokumen / Serah Terima Unit',
        speakerLabel: 'PIC / Pihak Terkait',
        speakerPlaceholder: 'Nama pihak terkait (opsional)',
        notesLabel: 'Uraian / Keterangan',
        notesPlaceholder: 'Tuliskan rincian pelaksanaan, jumlah, kondisi, atau fakta yang dicatat...',
        decisionLabel: 'Status / Kesepakatan / Catatan',
        decisionPlaceholder: 'Diterima baik / perlu perbaikan / catatan tambahan (opsional)',
        conclusionLabel: 'Kesimpulan / Penutup',
        conclusionPlaceholder: 'Ringkasan hasil akhir atau catatan serah terima...',
        closingStatement:
          'Demikian Berita Acara ini dibuat dengan sebenarnya untuk menjadi bukti dokumentasi dan arsip resmi perusahaan.',
      };
    case 'NOTULENSI_RAPAT':
    default:
      return {
        isBeritaAcara: false,
        pdfTitle: 'NOTULENSI RAPAT',
        pdfSubtitle: 'Catatan Resmi Pembahasan, Keputusan & Tindak Lanjut Meeting',
        subtypeShortLabel: 'Notulensi Rapat',
        titleLabel: 'Judul / Agenda Utama Rapat',
        titlePlaceholder: 'Contoh: Rapat Koordinasi Mingguan HRGA & Operasional',
        dateLabel: 'Tanggal Rapat',
        locationLabel: 'Lokasi / Ruang / Tautan',
        locationPlaceholder: 'Contoh: Ruang Meeting Lt. 2 / Google Meet',
        chairpersonLabel: 'Pimpinan Rapat',
        chairpersonPlaceholder: 'Contoh: HRGA Manager / Director',
        backgroundLabel: 'Tujuan / Latar Belakang Rapat',
        backgroundPlaceholder:
          'Ringkas tujuan utama pertemuan, konteks rapat, atau daftar agenda secara garis besar (opsional)...',
        participantsSectionTitle: 'Daftar Hadir Peserta',
        participantsSectionHint:
          'Pilih peserta dari database karyawan atau tambahkan manual (termasuk tamu/pihak eksternal).',
        discussionSectionTitle: 'Pokok Bahasan & Keputusan',
        discussionSectionHint:
          'Catat setiap topik yang dibahas beserta ringkasan diskusi dan keputusan/kesepakatan.',
        topicLabel: 'Pokok Bahasan / Topik',
        topicPlaceholder: 'Contoh: Evaluasi Disiplin Presensi Bulan Berjalan',
        speakerLabel: 'Pembicara / Pemateri',
        speakerPlaceholder: 'Nama pembicara (opsional)',
        notesLabel: 'Ringkasan Pembahasan',
        notesPlaceholder:
          'Tuliskan poin-poin penting diskusi, masukan, data yang disampaikan, atau isu yang muncul...',
        decisionLabel: 'Keputusan / Kesepakatan',
        decisionPlaceholder: 'Keputusan final yang disepakati pada topik ini (opsional)',
        conclusionLabel: 'Kesimpulan & Catatan Penutup',
        conclusionPlaceholder:
          'Ringkasan kesimpulan rapat, jadwal rapat berikutnya, atau catatan umum lainnya...',
        closingStatement:
          'Demikian notulensi rapat ini disusun sebagai catatan resmi dan pedoman pelaksanaan tindak lanjut bersama.',
      };
  }
}

export function createEmptyNotulensiParticipant(
  overrides?: Partial<NotulensiParticipantItem>,
): NotulensiParticipantItem {
  return {
    id: overrides?.id ?? nextLocalItemId('np'),
    name: overrides?.name ?? '',
    position: overrides?.position ?? '',
    department: overrides?.department ?? '',
    role: overrides?.role ?? 'Peserta',
    attendanceStatus: overrides?.attendanceStatus ?? 'HADIR',
  };
}

export function createEmptyNotulensiDiscussion(
  overrides?: Partial<NotulensiDiscussionItem>,
): NotulensiDiscussionItem {
  return {
    id: overrides?.id ?? nextLocalItemId('nd'),
    topic: overrides?.topic ?? '',
    notes: overrides?.notes ?? '',
    decision: overrides?.decision ?? '',
    speaker: overrides?.speaker ?? '',
  };
}

export function createEmptyNotulensiActionItem(
  overrides?: Partial<NotulensiActionItem>,
): NotulensiActionItem {
  return {
    id: overrides?.id ?? nextLocalItemId('na'),
    task: overrides?.task ?? '',
    pic: overrides?.pic ?? '',
    dueDate: overrides?.dueDate ?? '',
    status: overrides?.status ?? 'BELUM',
    note: overrides?.note ?? '',
  };
}

export function buildDefaultNotulensiState(): {
  participants: NotulensiParticipantItem[];
  discussionItems: NotulensiDiscussionItem[];
  actionItems: NotulensiActionItem[];
  meetingMedia: NotulensiMeetingMedia;
  showParticipantSignatures: boolean;
} {
  return {
    participants: [],
    discussionItems: [createEmptyNotulensiDiscussion({ id: 'nd_init_1' })],
    actionItems: [],
    meetingMedia: 'Tatap Muka',
    showParticipantSignatures: true,
  };
}

export function sanitizeNotulensiParticipants(
  items: readonly NotulensiParticipantItem[] | undefined | null,
): NotulensiParticipantItem[] {
  if (!Array.isArray(items)) return [];
  const result: NotulensiParticipantItem[] = [];
  const seenIds = new Set<string>();
  for (const item of items) {
    const name = item.name?.trim() ?? '';
    if (!name) continue;
    let id = item.id?.trim() || `np_${result.length + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${result.length + 1}`;
    }
    seenIds.add(id);
    result.push({
      id,
      name,
      ...(item.position?.trim() ? { position: item.position.trim() } : {}),
      ...(item.department?.trim() ? { department: item.department.trim() } : {}),
      ...(item.role?.trim() ? { role: item.role.trim() } : {}),
      attendanceStatus: item.attendanceStatus ?? 'HADIR',
    });
  }
  return result;
}

export function sanitizeNotulensiDiscussions(
  items: readonly NotulensiDiscussionItem[] | undefined | null,
): NotulensiDiscussionItem[] {
  if (!Array.isArray(items)) return [];
  const result: NotulensiDiscussionItem[] = [];
  const seenIds = new Set<string>();
  for (const item of items) {
    const topic = item.topic?.trim() ?? '';
    const notes = item.notes?.trim() ?? '';
    const decision = item.decision?.trim() ?? '';
    if (!topic && !notes && !decision) continue;
    let id = item.id?.trim() || `nd_${result.length + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${result.length + 1}`;
    }
    seenIds.add(id);
    result.push({
      id,
      topic: topic || `Poin ${result.length + 1}`,
      notes,
      ...(decision ? { decision } : {}),
      ...(item.speaker?.trim() ? { speaker: item.speaker.trim() } : {}),
    });
  }
  return result;
}

export function sanitizeNotulensiActions(
  items: readonly NotulensiActionItem[] | undefined | null,
): NotulensiActionItem[] {
  if (!Array.isArray(items)) return [];
  const result: NotulensiActionItem[] = [];
  const seenIds = new Set<string>();
  for (const item of items) {
    const task = item.task?.trim() ?? '';
    const pic = item.pic?.trim() ?? '';
    if (!task && !pic) continue;
    let id = item.id?.trim() || `na_${result.length + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${result.length + 1}`;
    }
    seenIds.add(id);
    result.push({
      id,
      task: task || '—',
      pic: pic || '—',
      ...(item.dueDate?.trim() ? { dueDate: item.dueDate.trim() } : {}),
      status: item.status ?? 'BELUM',
      ...(item.note?.trim() ? { note: item.note.trim() } : {}),
    });
  }
  return result;
}

export function calculateNotulensiSummary(params: {
  participants: readonly NotulensiParticipantItem[];
  discussionItems: readonly NotulensiDiscussionItem[];
  actionItems: readonly NotulensiActionItem[];
}): NotulensiSummary {
  const activeParticipants = params.participants.filter((p) => Boolean(p.name?.trim()));
  let hadirCount = 0;
  let terlambatCount = 0;
  let izinCount = 0;
  let tidakHadirCount = 0;

  for (const p of activeParticipants) {
    switch (p.attendanceStatus) {
      case 'TERLAMBAT':
        terlambatCount += 1;
        break;
      case 'IZIN':
        izinCount += 1;
        break;
      case 'TIDAK_HADIR':
        tidakHadirCount += 1;
        break;
      case 'HADIR':
      default:
        hadirCount += 1;
        break;
    }
  }

  const activeDiscussions = params.discussionItems.filter(
    (d) => Boolean(d.topic?.trim() || d.notes?.trim() || d.decision?.trim()),
  );
  const totalDecisions = activeDiscussions.filter((d) => Boolean(d.decision?.trim())).length;

  const activeActions = params.actionItems.filter((a) => Boolean(a.task?.trim() || a.pic?.trim()));
  let actionBelumCount = 0;
  let actionProsesCount = 0;
  let actionSelesaiCount = 0;

  for (const a of activeActions) {
    switch (a.status) {
      case 'SELESAI':
        actionSelesaiCount += 1;
        break;
      case 'PROSES':
        actionProsesCount += 1;
        break;
      case 'BELUM':
      default:
        actionBelumCount += 1;
        break;
    }
  }

  return {
    totalParticipants: activeParticipants.length,
    hadirCount,
    terlambatCount,
    izinCount,
    tidakHadirCount,
    totalDiscussions: activeDiscussions.length,
    totalDecisions,
    totalActions: activeActions.length,
    actionBelumCount,
    actionProsesCount,
    actionSelesaiCount,
  };
}

export function formatAttendanceStatusLabel(status?: NotulensiAttendanceStatus | null): string {
  switch (status) {
    case 'TERLAMBAT':
      return 'Terlambat';
    case 'IZIN':
      return 'Izin';
    case 'TIDAK_HADIR':
      return 'Tidak Hadir';
    case 'HADIR':
    default:
      return 'Hadir';
  }
}

export function formatActionStatusLabel(status?: NotulensiActionStatus | null): string {
  switch (status) {
    case 'SELESAI':
      return 'Selesai';
    case 'PROSES':
      return 'Proses';
    case 'BELUM':
    default:
      return 'Belum';
  }
}

export function formatNotulensiTimeRange(
  startTime?: string | null,
  endTime?: string | null,
): string {
  const start = startTime?.trim().replace(':', '.') ?? '';
  const end = endTime?.trim().replace(':', '.') ?? '';
  if (start && end) return `${start} – ${end} WIB`;
  if (start) return `${start} WIB – Selesai`;
  if (end) return `s.d. ${end} WIB`;
  return '—';
}

export function formatNotulensiDateWithDay(dateIso?: string | null): string {
  const trimmed = dateIso?.trim() ?? '';
  const parsed = parseDateOnly(trimmed);
  if (!parsed) return trimmed || '—';
  const dayIdx = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
  const weekday = WEEKDAY_NAMES_ID[dayIdx] ?? '';
  const dateLabel = formatDateOnlyId(trimmed);
  return weekday ? `${weekday}, ${dateLabel}` : dateLabel;
}

export interface NotulensiNoteBulletItem {
  text: string;
  isNumbered: boolean;
}

export function parseNotulensiNoteBullets(raw?: string | null): NotulensiNoteBulletItem[] {
  if (!raw) return [];
  const lines = raw.split(/\r?\n/);
  const result: NotulensiNoteBulletItem[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isNumbered = /^(?:\d+|[a-zA-Z])[.)]\s+/.test(trimmed);
    const cleaned = isNumbered ? trimmed : trimmed.replace(/^[-*•▪◦–—]+\s+/, '').trim();
    if (!cleaned) continue;
    result.push({ text: cleaned, isNumbered });
  }
  return result;
}

