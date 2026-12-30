import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import {
  formatLeaveExecutionDateText,
  formatNominalTaliAsih,
  PTK_EMPLOYMENT_TYPE_OPTIONS,
  resolveEffectiveLeaveDates,
  resolveIzinSakitApprovalMode,
  TALI_ASIH_ATTACHMENT_OPTIONS,
} from '../../features/documents/umum-form-helpers';
import { groupConsecutiveDates } from '../../features/leave-requests/leave-day-calculator';
import {
  calculateLeavePaidUnpaidSplit,
  findPaidLeaveReasonById,
  formatLeaveAbsenceCodeLabel,
} from '../../features/leave-requests/leave-policy-catalog';
import {
  DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
  resolveHrgaSummonStatusLabel,
  resolveSuratTeguranConfirmationStatusLabel,
  resolveSuratTeguranEscalationSummary,
} from '../../features/documents/hrga-summon-helpers';
import {
  calculateInterviewScoreSummary,
  formatInterviewRecommendationLabel,
} from '../../features/documents/interview-checklist';
import {
  calculateDailyChecklistSummaryByRange,
  formatDailyChecklistOrientationLabel,
  formatDailyChecklistRangeLabel,
  resolveChecklistDateRange,
  resolveDailyChecklistPdfOrientation,
} from '../../features/documents/daily-checklist';
import {
  calculateDailyReportSummary,
  formatDailyReportPeriodLabel,
  formatDailyReportStatusLabel,
} from '../../features/documents/daily-report';
import {
  calculateNotulensiSummary,
  formatNotulensiDateWithDay,
  formatNotulensiTimeRange,
  getNotulensiLabels,
} from '../../features/documents/notulensi';
import {
  formatSuratTeguranIncidentDateSpan,
  formatWeekdayShortId,
  getSuratTeguranTemplateMeta,
  summarizeSuratTeguranEntries,
} from '../../features/documents/surat-teguran-helpers';
import {
  DEFAULT_SP_HRGA_VALIDITY_PERIOD,
  resolveSpHrgaProseLabel,
} from '../../features/documents/surat-peringatan-hrga-helpers';
import { supportsCustomTembusan } from '../../features/documents/document-tembusan';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { formatDateOnlyId } from '../../lib/date-only';
import { formatWorkingDaysLabel } from '../../lib/formatters';
import { formatDurationMinutesId } from '../../lib/time-range';

export interface PreviewDetailRow {
  label: string;
  value: string;
  strong?: boolean;
  multiline?: boolean;
  tabular?: boolean;
}

export interface PreviewSectionModel {
  sectionTitle: string;
  rows: PreviewDetailRow[];
  extraSectionTitle?: string;
  extraRows?: PreviewDetailRow[];
}

export function buildPreviewSections(
  request: SubmissionRequest,
  subtypeLabel: string,
  requiresAttachment: boolean,
  workWeekSummary: string,
): PreviewSectionModel {
  const attachmentSuffix = requiresAttachment
    ? ' (lampirkan dokumen pendukung sesuai ketentuan perusahaan)'
    : '';

  const model: PreviewSectionModel = (() => {
    switch (request.category) {
    case 'surat-pkwt': {
      const isPermanent = request.details.contractType === 'PKWTT';
      return {
        sectionTitle: isPermanent
          ? 'II. Ketentuan Perjanjian Kerja Waktu Tidak Tertentu (PKWTT)'
          : 'II. Ketentuan Perjanjian Kerja Waktu Tertentu (PKWT)',
        rows: [
          {
            label: 'Jenis Perjanjian',
            value: isPermanent ? 'Waktu Tidak Tertentu (PKWTT)' : subtypeLabel,
            strong: true,
          },
          ...(request.details.contractNumber
            ? [
                {
                  label: isPermanent ? 'Nomor Surat PKWTT' : 'Nomor Surat PKWT',
                  value: request.details.contractNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: isPermanent ? 'Tanggal Mulai Kerja' : 'Tanggal Mulai Kontrak',
            value: formatDateOnlyId(request.details.startDate),
            tabular: true,
          },
          ...(request.details.endDate
            ? [
                {
                  label: 'Tanggal Berakhir Kontrak',
                  value: formatDateOnlyId(request.details.endDate),
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.representativeName
            ? [
                {
                  label: 'Pejabat Pihak Pertama',
                  value: formatContractPersonName(request.details.representativeName),
                },
              ]
            : []),
        ],
      };
    }

    case 'surat-offering':
      return {
        sectionTitle: 'II. Rincian Penawaran Kerja (Offering Letter)',
        rows: [
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Surat Offering', value: request.details.letterNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Mulai Bekerja',
            value: formatDateOnlyId(request.details.targetJoinDate),
            tabular: true,
          },
          {
            label: 'Batas Pengembalian Salinan',
            value: request.details.responseDeadline
              ? formatDateOnlyId(request.details.responseDeadline)
              : '—',
            tabular: true,
          },
          {
            label: 'Alamat Kandidat',
            value:
              request.details.recipientAddress ||
              request.details.employeeSnapshot?.ktpAddress ||
              request.details.workLocation ||
              '—',
            multiline: true,
          },
          {
            label: 'Status Kepegawaian & Grade',
            value: [
              request.details.employmentStatusText || 'PKWT 6 bulan',
              request.details.grade ? `Grade ${request.details.grade}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
          },
          {
            label: 'Gaji Pokok & Insentif',
            value:
              [
                request.details.baseSalary ? `Gaji Pokok: ${request.details.baseSalary}` : '',
                request.details.incentive ? `Insentif: ${request.details.incentive}` : '',
                request.details.compensationSummary || '',
              ]
                .filter(Boolean)
                .join(' | ') || '—',
            multiline: true,
          },
        ],
      };

    case 'pakta-integritas':
      return {
        sectionTitle: 'II. Rincian Komitmen Pakta Integritas',
        rows: [
          {
            label: 'Tanggal Tanda Tangan',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          {
            label: 'Ruang Lingkup Komitmen',
            value:
              'Etika Usaha dan Pedoman Perilaku PT Putra Mandiri Perkasa Indonesia dan Grup',
          },
        ],
      };

    case 'perjanjian-kerahasiaan':
      return {
        sectionTitle: 'II. Rincian Perjanjian Kerahasiaan (NDA)',
        rows: [
          { label: 'Jenis Perjanjian', value: subtypeLabel, strong: true },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Perjanjian Kerahasiaan',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Tanggal Perjanjian',
            value: request.details.effectiveDate
              ? formatDateOnlyId(request.details.effectiveDate)
              : '—',
            tabular: true,
          },
          {
            label: 'Ketentuan Masa Berlaku',
            value: request.details.postEmploymentYears
              ? `Mengikat pasca hubungan kerja (+ ${request.details.postEmploymentYears})`
              : 'Tetap mengikat setelah hubungan kerja berakhir (Pasal 5 ayat 4)',
          },
          {
            label: 'Ruang Lingkup Kerahasiaan',
            value:
              request.details.confidentialityScope ||
              'Sesuai definisi Informasi Rahasia Pasal 2 (media elektronik/cetak, produk, pelanggan, pemasok, keuangan, penemuan, strategi, HKI)',
            multiline: true,
          },
        ],
      };

    case 'pb-kompensasi':
      return {
        sectionTitle: 'II. Rincian Perjanjian Bersama (PB) Kompensasi',
        rows: [
          { label: 'Kategori Kompensasi', value: `${subtypeLabel}${attachmentSuffix}`, strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Perjanjian Bersama', value: request.details.letterNumber, tabular: true }]
            : []),
          ...(request.details.pkwtNumber
            ? [{ label: 'Nomor PKWT Acuan', value: request.details.pkwtNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Mulai Masa PKWT',
            value: request.details.joinDate ? formatDateOnlyId(request.details.joinDate) : '—',
            tabular: true,
          },
          {
            label: 'Tanggal Berakhir Masa PKWT',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          {
            label: 'Nominal / Rincian Kompensasi',
            value:
              request.details.compensationAmount ||
              request.details.compensationSummary ||
              '—',
            multiline: true,
          },
          ...(request.details.reason
            ? [{ label: 'Dasar Kesepakatan', value: request.details.reason, multiline: true }]
            : []),
        ],
      };

    case 'surat-phk':
      return {
        sectionTitle: 'II. Rincian Perjanjian Bersama Pengakhiran Hubungan Kerja',
        rows: [
          { label: 'Kategori PHK', value: `${subtypeLabel}${attachmentSuffix}`, strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Perjanjian Bersama', value: request.details.letterNumber, tabular: true }]
            : []),
          ...(request.details.pkwtNumber
            ? [{ label: 'Nomor PKWT Sebelumnya', value: request.details.pkwtNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Mulai Bekerja',
            value: request.details.joinDate ? formatDateOnlyId(request.details.joinDate) : '—',
            tabular: true,
          },
          {
            label: 'Tanggal Efektif Pengakhiran',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          ...(request.details.compensationSummary
            ? [
                {
                  label: 'Rincian Penyelesaian Hak',
                  value: request.details.compensationSummary,
                  multiline: true,
                },
              ]
            : []),
          ...(request.details.reason
            ? [{ label: 'Catatan Pengakhiran', value: request.details.reason, multiline: true }]
            : []),
        ],
      };

    case 'pb-pengakhiran':
      return {
        sectionTitle: 'II. Rincian Perjanjian Bersama Pemutusan Hubungan Kerja',
        rows: [
          { label: 'Dasar Pengakhiran', value: `${subtypeLabel}${attachmentSuffix}`, strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Perjanjian Bersama', value: request.details.letterNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Efektif Pemutusan',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          ...(request.details.terminationReasonText
            ? [{ label: 'Alasan Kustom', value: request.details.terminationReasonText, multiline: true }]
            : []),
          ...(request.details.compensationNote
            ? [{ label: 'Catatan Tambahan Pasal 2', value: request.details.compensationNote, multiline: true }]
            : []),
        ],
      };

    case 'risalah-bipartite':
      return {
        sectionTitle: 'II. Rincian Risalah Perundingan Bipartit & Daftar Hadir',
        rows: [
          { label: 'Dasar Perundingan', value: subtypeLabel, strong: true },
          {
            label: 'Tanggal Efektif Pemutusan',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          { label: 'Pukul', value: request.details.meetingTime || '11:00 WIB – selesai' },
          { label: 'Tempat', value: request.details.meetingPlace || 'PT Putra Mandiri Perkasa Indonesia' },
          { label: 'Agenda', value: request.details.meetingAgenda || 'Perundingan Bipartit' },
          ...(request.details.terminationReasonText
            ? [{ label: 'Alasan Kustom', value: request.details.terminationReasonText, multiline: true }]
            : []),
        ],
      };

    case 'sk-kerja':
      return {
        sectionTitle: 'II. Keterangan Status Kepegawaian (SK Kerja)',
        rows: [
          { label: 'Jenis SK Kerja', value: subtypeLabel, strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Surat Keterangan', value: request.details.letterNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Mulai Bekerja',
            value: formatDateOnlyId(request.details.joinDate),
            tabular: true,
          },
          {
            label: 'Sampai Dengan Tanggal',
            value: request.details.endDate
              ? formatDateOnlyId(request.details.endDate)
              : formatDateOnlyId(request.requestDate),
            tabular: true,
          },
          ...(request.details.reasonForLeaving
            ? [{ label: 'Alasan Berhenti', value: request.details.reasonForLeaving }]
            : []),
          { label: 'Keperluan Surat', value: request.details.purpose },
          ...(request.details.reason
            ? [{ label: 'Uraian Tambahan', value: request.details.reason, multiline: true }]
            : []),
        ],
      };

    case 'surat-referensi':
      return {
        sectionTitle: 'II. Keterangan Pengalaman & Riwayat Kerja (Referensi Kerja)',
        rows: [
          { label: 'Jenis Surat Referensi', value: subtypeLabel, strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Surat Referensi', value: request.details.letterNumber, tabular: true }]
            : []),
          {
            label: 'Tanggal Mulai Bekerja',
            value: formatDateOnlyId(request.details.joinDate),
            tabular: true,
          },
          {
            label: 'Tanggal Berakhir Bekerja',
            value: formatDateOnlyId(request.details.endDate),
            tabular: true,
          },
          {
            label: 'Alasan Berhenti',
            value: request.details.reason,
            multiline: true,
          },
          ...(request.details.purpose
            ? [{ label: 'Keperluan / Tujuan Surat', value: request.details.purpose }]
            : []),
        ],
      };

    case 'surat-teguran': {
      const confirmationStatusLabel = resolveSuratTeguranConfirmationStatusLabel(
        request.details.confirmationDeadline,
        request.details.directSupervisor,
        request.details.summonScheduleNote,
      );
      const templateMeta = getSuratTeguranTemplateMeta(request.details.teguranTemplate);
      const entries = request.details.incidentEntries ?? [];
      const entrySummary = summarizeSuratTeguranEntries(entries);
      const attachmentListText =
        entries.length > 0
          ? entries
              .map((entry, idx) => {
                const weekday = formatWeekdayShortId(entry.date);
                const dateText = `${weekday ? `${weekday}, ` : ''}${formatDateOnlyId(
                  entry.date,
                )}`;
                const timePart = entry.actualTime
                  ? entry.scheduledTime
                    ? ` · Jadwal ${entry.scheduledTime}, Hadir ${entry.actualTime}`
                    : ` · Pukul ${entry.actualTime}`
                  : '';
                const latePart =
                  typeof entry.lateMinutes === 'number'
                    ? ` (${entry.lateMinutes} menit)`
                    : '';
                const notePart = entry.note ? ` — ${entry.note}` : '';
                return `${idx + 1}. ${dateText}${timePart}${latePart}${notePart}`;
              })
              .join('\n')
          : '';
      return {
        sectionTitle: 'II. Rincian Surat Teguran Karyawan',
        rows: [
          {
            label: 'Bentuk & Template Surat',
            value: request.details.teguranTemplate
              ? `Surat Teguran — ${templateMeta.label}`
              : 'Surat Teguran (Bertempo / Pra-SP)',
            strong: true,
          },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Surat Teguran',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Tanggal Kejadian / Pelanggaran',
            value: formatSuratTeguranIncidentDateSpan(
              entries,
              request.details.incidentDate,
            ),
            tabular: true,
          },
          ...(request.details.ruleReference
            ? [{ label: 'Dasar Ketentuan / SOP', value: request.details.ruleReference }]
            : []),
          {
            label: 'Masa Evaluasi / Tempo',
            value:
              request.details.validityPeriod || DEFAULT_SURAT_TEGURAN_VALIDITY_PERIOD,
          },
          {
            label: 'Eskalasi Bila Tidak Ada Perubahan',
            value: resolveSuratTeguranEscalationSummary(request.details.priorSpLevel),
          },
          {
            label: 'Ringkasan / Pokok Pelanggaran',
            value: request.details.violationSummary || '—',
            multiline: true,
          },
          ...(entries.length > 0
            ? [
                {
                  label: `Lampiran Rincian (${entrySummary.count} tanggal${
                    entrySummary.totalLateMinutes > 0
                      ? ` · ${entrySummary.totalLateMinutes} menit`
                      : ''
                  })`,
                  value: attachmentListText,
                  multiline: true,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.correctiveExpectation
            ? [
                {
                  label: 'Arahan Perbaikan & Tindak Lanjut',
                  value: request.details.correctiveExpectation,
                  multiline: true,
                },
              ]
            : []),
          {
            label: 'Konfirmasi Atasan Langsung & HRGA',
            value: confirmationStatusLabel,
            strong: true,
          },
        ],
      };
    }

    case 'surat-peringatan-hrga': {
      const spProseLabel = resolveSpHrgaProseLabel(
        request.details.typeCode,
        request.details.spLabelOverride,
      );
      return {
        sectionTitle: 'II. Rincian Surat Peringatan (HRGA)',
        rows: [
          {
            label: 'Tingkat Surat Peringatan',
            value: spProseLabel,
            strong: true,
          },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Surat Peringatan',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Saudara/Saudari',
            value:
              (request.details.recipientNameOverride || request.employee.fullName).toUpperCase(),
          },
          {
            label: 'NIK',
            value:
              request.details.recipientNik ||
              request.employee.employeeNumber ||
              '—',
            tabular: true,
          },
          {
            label: 'Bagian',
            value:
              (request.details.recipientSection || request.employee.department).toUpperCase(),
          },
          {
            label: 'Kronologi Kesalahan',
            value: request.details.chronology || '—',
            multiline: true,
          },
          {
            label: 'Dasar Pelanggaran',
            value: request.details.violationBasis || '—',
          },
          {
            label: 'Acuan Peraturan Perusahaan',
            value: request.details.ruleQuote
              ? `${request.details.ruleReference} — “${request.details.ruleQuote}”`
              : request.details.ruleReference,
            multiline: true,
          },
          {
            label: 'Masa Berlaku SP',
            value: request.details.validityPeriod || DEFAULT_SP_HRGA_VALIDITY_PERIOD,
          },
          ...(request.details.issuerName
            ? [
                {
                  label: 'Dibuat oleh',
                  value: request.details.issuerTitle
                    ? `${formatContractPersonName(request.details.issuerName)} (${request.details.issuerTitle})`
                    : formatContractPersonName(request.details.issuerName),
                },
              ]
            : []),
        ],
      };
    }

    case 'surat-umum':
      return {
        sectionTitle: 'II. Rincian Surat Umum HRGA',
        rows: [
          { label: 'Kategori Surat', value: subtypeLabel, strong: true },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Surat',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.letterTitle
            ? [{ label: 'Judul Surat', value: request.details.letterTitle, strong: true }]
            : []),
          { label: 'Perihal', value: request.details.letterSubject, strong: true },
          ...(request.details.attachmentLabel
            ? [{ label: 'Lampiran', value: request.details.attachmentLabel }]
            : []),
          { label: 'Kepada Yth.', value: request.details.recipientName },
          ...(request.details.recipientAddress
            ? [
                {
                  label: 'Alamat / Tujuan',
                  value: request.details.recipientAddress,
                  multiline: true,
                },
              ]
            : []),
          { label: 'Isi Surat', value: request.details.bodyContent, multiline: true },
          ...(request.details.closingContent
            ? [
                {
                  label: 'Kalimat Penutup',
                  value: request.details.closingContent,
                  multiline: true,
                },
              ]
            : []),
          ...(request.details.ccList
            ? [
                {
                  label: 'Tembusan',
                  value: request.details.ccList,
                  multiline: true,
                },
              ]
            : []),
        ],
      };

    case 'internal-memo':
      return {
        sectionTitle: 'II. Rincian Surat Internal Memo',
        rows: [
          { label: 'Jenis Memo', value: subtypeLabel, strong: true },
          {
            label: 'Tujuan Sebaran',
            value:
              (request.details.targetScope ??
                (request.employee.fullName.trim() ? 'specific-employee' : 'all-employees')) ===
              'all-employees'
                ? 'Semua Karyawan (Sebaran Umum)'
                : 'Karyawan Spesifik',
          },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Memo',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Judul Memo',
            value: request.details.letterTitle?.trim() || 'INTERNAL MEMO',
            strong: true,
          },
          { label: 'Kepada', value: request.details.recipientName },
          {
            label: 'Dari',
            value: request.details.senderUnit?.trim() || 'HRGA Department',
          },
          { label: 'Perihal', value: request.details.letterSubject, strong: true },
          ...(request.details.attachmentLabel
            ? [{ label: 'Lampiran', value: request.details.attachmentLabel }]
            : []),
          { label: 'Isi Memo', value: request.details.bodyContent, multiline: true },
          ...(request.details.closingContent
            ? [
                {
                  label: 'Kalimat Penutup',
                  value: request.details.closingContent,
                  multiline: true,
                },
              ]
            : []),
          ...(request.details.ccList
            ? [
                {
                  label: 'Tembusan',
                  value: request.details.ccList,
                  multiline: true,
                },
              ]
            : []),
        ],
      };

    case 'surat-pemberitahuan':
      return {
        sectionTitle: 'II. Rincian Surat Pemberitahuan',
        rows: [
          { label: 'Kategori Surat', value: subtypeLabel, strong: true },
          {
            label: 'Tujuan Sebaran',
            value:
              (request.details.targetScope ??
                (request.employee.fullName.trim() ? 'specific-employee' : 'all-employees')) ===
              'all-employees'
                ? 'Semua Karyawan (Sebaran Umum)'
                : 'Karyawan Spesifik',
          },
          ...(request.details.letterNumber
            ? [
                {
                  label: 'Nomor Surat',
                  value: request.details.letterNumber,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Judul Surat',
            value: request.details.letterTitle?.trim() || 'SURAT PEMBERITAHUAN',
            strong: true,
          },
          { label: 'Perihal', value: request.details.letterSubject, strong: true },
          ...(request.details.attachmentLabel
            ? [{ label: 'Lampiran', value: request.details.attachmentLabel }]
            : []),
          { label: 'Kepada Yth.', value: request.details.recipientName },
          ...(request.details.recipientAddress
            ? [
                {
                  label: 'Unit / Lokasi Sebaran',
                  value: request.details.recipientAddress,
                  multiline: true,
                },
              ]
            : []),
          { label: 'Isi Surat', value: request.details.bodyContent, multiline: true },
          ...(request.details.closingContent
            ? [
                {
                  label: 'Kalimat Penutup',
                  value: request.details.closingContent,
                  multiline: true,
                },
              ]
            : []),
          ...(request.details.ccList
            ? [
                {
                  label: 'Tembusan',
                  value: request.details.ccList,
                  multiline: true,
                },
              ]
            : []),
        ],
      };

    case 'form-checklist': {
      const checkedCount = request.details.checklistItems.filter((item) => item.checked).length;
      return {
        sectionTitle: 'II. Kelengkapan Dokumen Karyawan',
        rows: [
          {
            label: 'Bergabung Pada',
            value: request.details.joinDate ? formatDateOnlyId(request.details.joinDate) : '—',
            tabular: true,
            strong: true,
          },
          {
            label: 'Ringkasan Kelengkapan',
            value: `${checkedCount} / ${request.details.checklistItems.length} dokumen tercentang`,
            tabular: true,
          },
          ...request.details.checklistItems.map((item, idx) => ({
            label: `${idx + 1}. ${item.label}`,
            value: `${item.checked ? 'Ada (✓)' : 'Belum ada'}${item.note ? ` — ${item.note}` : ''}`,
          })),
        ],
      };
    }

    case 'checklist-interview': {
      const summary = calculateInterviewScoreSummary(request.details.criteriaItems);
      return {
        sectionTitle: 'II. Ringkasan Evaluasi Interview HR',
        rows: [
          { label: 'Kategori Interview', value: subtypeLabel, strong: true },
          {
            label: 'Metode & Perusahaan Terakhir',
            value: [
              request.details.interviewMethod || 'Tatap Muka',
              request.details.lastCompany || '',
              request.details.lastPosition ? `(${request.details.lastPosition})` : '',
            ]
              .filter(Boolean)
              .join(' · '),
          },
          {
            label: 'Hasil Penilaian HR',
            value:
              summary.answeredCount > 0
                ? `${summary.answeredCount} / ${summary.totalCount} aspek dinilai (A: ${summary.countA} · B: ${summary.countB} · C: ${summary.countC})`
                : `0 / ${summary.totalCount} aspek dinilai`,
            tabular: true,
          },
          {
            label: 'Rekomendasi HR',
            value: formatInterviewRecommendationLabel(request.details.hrRecommendation),
            strong: true,
          },
          ...(request.details.strengthsSummary
            ? [
                {
                  label: 'Kelebihan Utama Kandidat',
                  value: request.details.strengthsSummary,
                  multiline: true,
                },
              ]
            : []),
          ...(request.details.clarificationNotes
            ? [
                {
                  label: 'Hal Perlu Perhatian / Klarifikasi',
                  value: request.details.clarificationNotes,
                  multiline: true,
                },
              ]
            : []),
        ],
      };
    }

    case 'checklist-daily': {
      const range = resolveChecklistDateRange({
        startDate: request.details.startDate,
        endDate: request.details.endDate,
        periodMonth: request.details.periodMonth,
        requestDate: request.requestDate,
      });
      const summary = calculateDailyChecklistSummaryByRange(
        request.details.tasks,
        range.startDate,
        range.endDate,
        undefined,
        undefined,
        request.details.includeSunday ?? true,
      );
      const orientationDecision = resolveDailyChecklistPdfOrientation({
        setting: request.details.pdfOrientation,
        dayCount: summary.totalDays,
        tasks: request.details.tasks,
      });
      const orientationLabel = formatDailyChecklistOrientationLabel(orientationDecision.resolved);
      const orientationDisplay =
        orientationDecision.setting === 'auto'
          ? `Otomatis (${orientationLabel})`
          : `${orientationLabel} (Manual)`;
      return {
        sectionTitle: 'II. Ringkasan Checklist Daily HRD',
        rows: [
          {
            label: 'Periode Checklist',
            value: formatDailyChecklistRangeLabel(range.startDate, range.endDate),
            strong: true,
          },
          {
            label: 'Orientasi Cetak PDF',
            value: orientationDisplay,
          },
          {
            label: 'Ringkasan Pelaksanaan',
            value: `${summary.totalTasks} aktivitas · ${summary.totalChecks} centang (${summary.completionRatePercent}% dari ${summary.totalTargetSlots} slot hari kerja)`,
            tabular: true,
          },
          ...request.details.tasks.map((task, idx) => ({
            label: `${idx + 1}. ${task.label}`,
            value: `${summary.perTaskCount[task.code] ?? task.checkedDates?.length ?? task.checkedDays.length} hari tercentang${task.note ? ` — ${task.note}` : ''}`,
            tabular: true,
          })),
          ...(request.details.notes
            ? [
                {
                  label: 'Catatan Bulanan HRD',
                  value: request.details.notes,
                  multiline: true,
                },
              ]
            : []),
        ],
      };
    }

    case 'notulensi': {
      const labels = getNotulensiLabels(request.details.typeCode);
      const summary = calculateNotulensiSummary({
        participants: request.details.participants,
        discussionItems: request.details.discussionItems,
        actionItems: request.details.actionItems,
      });
      return {
        sectionTitle: `II. Ringkasan ${labels.subtypeShortLabel}`,
        rows: [
          { label: labels.titleLabel, value: request.details.title || '—', strong: true },
          ...(request.details.letterNumber
            ? [{ label: 'Nomor Dokumen', value: request.details.letterNumber }]
            : []),
          {
            label: 'Hari / Tanggal',
            value: formatNotulensiDateWithDay(request.details.eventDate || request.requestDate),
          },
          {
            label: 'Waktu',
            value: formatNotulensiTimeRange(request.details.startTime, request.details.endTime),
          },
          {
            label: 'Lokasi / Media',
            value: [request.details.location, request.details.meetingMedia]
              .filter(Boolean)
              .join(' · ') || '—',
          },
          {
            label: 'Ringkasan Isi',
            value: `${summary.totalParticipants} peserta (${summary.hadirCount} hadir) · ${summary.totalDiscussions} poin · ${summary.totalActions} tindak lanjut`,
            tabular: true,
          },
          ...(request.details.conclusion
            ? [{ label: 'Kesimpulan', value: request.details.conclusion, multiline: true }]
            : []),
        ],
      };
    }

    case 'daily-report': {
      const summary = calculateDailyReportSummary(request.details.entries);
      const periodLabel = formatDailyReportPeriodLabel({
        typeCode: request.details.typeCode,
        reportDate: request.details.reportDate || request.requestDate,
        startDate: request.details.startDate,
        endDate: request.details.endDate,
      });
      return {
        sectionTitle: 'II. Ringkasan Daily Report HRD',
        rows: [
          { label: 'Periode / Tanggal Laporan', value: periodLabel, strong: true },
          ...(request.details.sourceChecklistNumber
            ? [
                {
                  label: 'Sumber Checklist Daily',
                  value: `${request.details.sourceChecklistNumber}${request.details.sourceChecklistPeriod ? ` (${request.details.sourceChecklistPeriod})` : ''}`,
                },
              ]
            : []),
          {
            label: 'Capaian',
            value: `${summary.selesai} selesai · ${summary.proses} proses · ${summary.belum} belum (${summary.completionPercent}%)`,
            tabular: true,
          },
          ...request.details.entries.map((entry, idx) => ({
            label: `${idx + 1}. ${entry.label}`,
            value: `[${formatDailyReportStatusLabel(entry.status)}] ${entry.detail || entry.output || '—'}`,
            multiline: true,
          })),
          ...(request.details.summary
            ? [{ label: 'Ringkasan Umum', value: request.details.summary, multiline: true }]
            : []),
        ],
      };
    }

    case 'permohonan-cuti': {
      const cutiTypeCode = (request.details.typeCode || '').toUpperCase();
      const isTahunan = cutiTypeCode === 'CUTI_TAHUNAN' || cutiTypeCode === 'CUTI-TAHUNAN';
      const isPenting = cutiTypeCode === 'CUTI_PENTING';
      const unit = isTahunan ? 'hk' : request.details.dayUnit === 'k' ? 'k' : 'hk';
      const effectiveDates = resolveEffectiveLeaveDates({
        startDate: request.details.startDate,
        endDate: request.details.endDate,
        leaveDates: request.details.leaveDates,
      });
      const segments = groupConsecutiveDates(effectiveDates);
      const isPaidSpecialRequest =
        Boolean(findPaidLeaveReasonById(request.details.absenceCode)) ||
        (!isTahunan && isPenting);
      const activeDays =
        isPaidSpecialRequest || unit === 'k'
          ? effectiveDates.length > 0
            ? effectiveDates.length
            : typeof request.details.calendarDays === 'number' &&
                request.details.calendarDays > 0
              ? request.details.calendarDays
              : request.details.workingDays
          : request.details.workingDays;
      const daySummary =
        isPaidSpecialRequest || unit === 'k'
          ? `${activeDays} hari${unit === 'k' ? ' kalender (k.)' : ''}`
          : `${formatWorkingDaysLabel(activeDays)} (hk. · acuan: ${workWeekSummary})`;
      const startTrim = request.details.startDate?.trim() ?? '';
      const endTrim = request.details.endDate?.trim() ?? '';
      const isSingleDay =
        segments.length === 1
          ? segments[0].isSingleDay
          : Boolean(startTrim && (!endTrim || startTrim === endTrim));
      const executionLabel = isTahunan
        ? 'Pelaksanaan cuti tahunan'
        : isPenting
          ? 'Pelaksanaan izin dibayar'
          : 'Pelaksanaan izin tidak dibayar';
      const categoryDisplay = `${subtypeLabel}${attachmentSuffix}`;
      const jpayrollSummary = [
        request.details.leaveEntitlementYear
          ? `Tahun ${request.details.leaveEntitlementYear}`
          : '',
        request.details.leaveQuotaDays ? `Hak ${request.details.leaveQuotaDays} hk.` : '',
        request.details.leaveTakenDays ? `Diambil ${request.details.leaveTakenDays} hk.` : '',
        request.details.leaveRemainingDays ? `Sisa ${request.details.leaveRemainingDays} hk.` : '',
      ]
        .filter(Boolean)
        .join(' · ');

      const leaveSplit = calculateLeavePaidUnpaidSplit({
        typeCode: cutiTypeCode,
        absenceCode: request.details.absenceCode,
        requestedDays: typeof activeDays === 'number' ? activeDays : 0,
        leaveRemainingDays: request.details.leaveRemainingDays,
        dates: effectiveDates,
      });

      const executionDisplayDates =
        leaveSplit.isPaidSpecial &&
        leaveSplit.paidDates.length > 0 &&
        leaveSplit.paidDates.length < effectiveDates.length
          ? leaveSplit.paidDates
          : effectiveDates;
      const executionSegments = groupConsecutiveDates(executionDisplayDates);
      const isExecutionSingleDay =
        executionSegments.length === 1
          ? executionSegments[0].isSingleDay
          : isSingleDay;

      const executionRows: PreviewDetailRow[] =
        executionSegments.length > 1
          ? [
              {
                label: executionLabel,
                value: formatLeaveExecutionDateText(
                  executionDisplayDates[0] ?? request.details.startDate,
                  executionDisplayDates[executionDisplayDates.length - 1] ??
                    request.details.endDate,
                  {
                    format: 'display',
                    leaveDates: executionDisplayDates,
                  },
                ),
                strong: true,
                tabular: true,
              },
              {
                label: 'Rincian Tanggal Terpilih',
                value: executionSegments
                  .map((seg, idx) =>
                    seg.isSingleDay
                      ? `${idx + 1}. ${formatDateOnlyId(seg.startDate)} (1 hari — tunggal)`
                      : `${idx + 1}. ${formatDateOnlyId(seg.startDate)} s/d ${formatDateOnlyId(seg.endDate)} (${seg.days} hari)`,
                  )
                  .join('\n'),
                multiline: true,
                tabular: true,
              },
            ]
          : isExecutionSingleDay
            ? [
                {
                  label: executionLabel,
                  value: formatDateOnlyId(executionSegments[0]?.startDate ?? startTrim),
                  tabular: true,
                },
              ]
            : [
                {
                  label: 'Pelaksanaan (Dari Tanggal)',
                  value:
                    executionSegments[0]?.startDate || startTrim
                      ? formatDateOnlyId(executionSegments[0]?.startDate ?? startTrim)
                      : '—',
                  tabular: true,
                },
                {
                  label: 'Pelaksanaan (s/d Tanggal)',
                  value:
                    executionSegments[0]?.endDate || endTrim
                      ? formatDateOnlyId(executionSegments[0]?.endDate ?? endTrim)
                      : '—',
                  tabular: true,
                },
              ];

      const attachmentList = request.details.attachments ?? [];
      const attachmentSummaryParts: string[] = [];
      if (attachmentList.length > 0) {
        attachmentSummaryParts.push(
          `${attachmentList.length} berkas (${attachmentList.map((a) => a.name).join(', ')})`,
        );
      }
      if (request.details.attachmentNote?.trim()) {
        attachmentSummaryParts.push(request.details.attachmentNote.trim());
      }
      const absenceCodeDisplay = request.details.absenceCode?.trim()
        ? formatLeaveAbsenceCodeLabel(request.details.absenceCode)
        : '';

      return {
        sectionTitle: 'II. Form Permohonan Cuti Tahunan dan Izin Tidak Masuk Kerja',
        rows: [
          { label: 'Kategori Permohonan', value: categoryDisplay || '—', strong: true },
          ...(absenceCodeDisplay
            ? [{ label: 'Kode Ketidakhadiran', value: absenceCodeDisplay, strong: true }]
            : []),
          ...executionRows,
          ...(leaveSplit.hasUnpaidExcess && leaveSplit.unpaidDates.length > 0
            ? [
                {
                  label: 'Pelaksanaan izin tidak dibayar',
                  value: formatLeaveExecutionDateText(
                    leaveSplit.unpaidDates[0],
                    leaveSplit.unpaidDates[leaveSplit.unpaidDates.length - 1],
                    {
                      format: 'display',
                      leaveDates: leaveSplit.unpaidDates,
                    },
                  ),
                  strong: true,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Jumlah Hari Diminta',
            value: daySummary,
            strong: true,
            tabular: true,
          },
          ...(leaveSplit.hasUnpaidExcess
            ? [
                {
                  label: 'Pembagian Otomatis',
                  value: `${leaveSplit.paidDays} ${unit}. ${isTahunan ? 'Cuti Tahunan' : 'Izin Dibayar'} + ${leaveSplit.unpaidDays} ${unit}. Izin Tidak Dibayar`,
                  strong: true,
                  tabular: true,
                },
              ]
            : []),
          ...(jpayrollSummary
            ? [{ label: 'Catatan (Generate by sistem Jpayroll)', value: jpayrollSummary, tabular: true }]
            : []),
          ...(request.details.supervisorName
            ? [
                {
                  label: 'Persetujuan (Nama Manager)',
                  value: formatContractPersonName(request.details.supervisorName),
                },
              ]
            : []),
          { label: 'KETERANGAN (* Alasan izin/ cuti)', value: request.details.reason || '—', multiline: true },
          ...(attachmentSummaryParts.length > 0
            ? [
                {
                  label: 'Lampiran Pendukung',
                  value: attachmentSummaryParts.join(' · '),
                  multiline: true,
                },
              ]
            : []),
          {
            label: 'TTD Pemohon',
            value: request.details.employeeSignatureDataUrl
              ? 'Terpasang (otomatis tercetak di kolom Pemohon)'
              : 'Belum dipasang (kolom kosong untuk tanda tangan manual)',
          },
          ...(request.signatureConfig?.approverSignatureDataUrl
            ? [
                {
                  label: 'TTD Menyetujui',
                  value: 'Terpasang (otomatis tercetak di kolom Persetujuan)',
                },
              ]
            : []),
        ],
        extraSectionTitle: 'III. Kontak Selama Cuti dan Pengalihan Tugas',
        extraRows: [
          {
            label: 'Kontak yang Dapat Dihubungi',
            value: request.details.contactDuringAbsence || '—',
          },
          {
            label: 'Pekerjaan Dialihkan Kepada',
            value: request.details.handoverTo
              ? formatContractPersonName(request.details.handoverTo)
              : '—',
          },
          {
            label: 'Catatan Serah Terima',
            value: request.details.handoverNotes || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'izin-masuk-terlambat': {
      const absenceCodeDisplay = request.details.absenceCode?.trim()
        ? formatLeaveAbsenceCodeLabel(request.details.absenceCode)
        : '';
      return {
        sectionTitle: 'II. Rincian Izin Masuk Terlambat',
        rows: [
          { label: 'Kategori Keterlambatan', value: `${subtypeLabel}${attachmentSuffix}` || '—', strong: true },
          ...(absenceCodeDisplay
            ? [{ label: 'Kode Ketidakhadiran', value: absenceCodeDisplay, strong: true }]
            : []),
          {
            label: 'Tanggal Izin',
            value: request.details.date ? formatDateOnlyId(request.details.date) : '—',
            tabular: true,
          },
          ...(request.details.scheduledStartTime
            ? [
                {
                  label: 'Jadwal Masuk',
                  value: `${request.details.scheduledStartTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Jam Masuk Tercatat',
            value: request.details.arrivalTime ? `${request.details.arrivalTime} WIB` : '—',
            tabular: true,
          },
          ...(request.details.supervisorName
            ? [
                {
                  label: 'Manager / Atasan Penyetuju',
                  value: formatContractPersonName(request.details.supervisorName),
                },
              ]
            : []),
          { label: 'Alasan Keterlambatan', value: request.details.reason || '—', multiline: true },
          {
            label: 'Rencana Penyesuaian Pekerjaan',
            value: request.details.workContinuationPlan || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'izin-keluar': {
      const absenceCodeDisplay = request.details.absenceCode?.trim()
        ? formatLeaveAbsenceCodeLabel(request.details.absenceCode)
        : '';
      return {
        sectionTitle: 'II. Rincian Izin Keluar Kantor',
        rows: [
          { label: 'Jenis Izin Keluar', value: subtypeLabel || '—', strong: true },
          ...(absenceCodeDisplay
            ? [{ label: 'Kode Ketidakhadiran', value: absenceCodeDisplay, strong: true }]
            : []),
          {
            label: 'Tanggal Izin',
            value: request.details.date ? formatDateOnlyId(request.details.date) : '—',
            tabular: true,
          },
          ...(request.details.scheduledEndTime
            ? [
                {
                  label: 'Jadwal Pulang',
                  value: `${request.details.scheduledEndTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          {
            label: request.details.typeCode === 'PULANG_AWAL' ? 'Jam Pulang Tercatat' : 'Jam Keluar',
            value: request.details.startTime ? `${request.details.startTime} WIB` : '—',
            tabular: true,
          },
          {
            label: 'Jam Perkiraan Kembali / Selesai',
            value: request.details.endTime ? `${request.details.endTime} WIB` : '—',
            tabular: true,
          },
          {
            label: 'Perkiraan Durasi',
            value: request.details.durationMinutes
              ? formatDurationMinutesId(request.details.durationMinutes)
              : '—',
            tabular: true,
          },
          ...(request.details.destination
            ? [{ label: 'Lokasi / Tujuan', value: request.details.destination }]
            : []),
          ...(request.details.supervisorName
            ? [
                {
                  label: 'Atasan Penyetuju',
                  value: formatContractPersonName(request.details.supervisorName),
                },
              ]
            : []),
          { label: 'Keperluan Keluar', value: request.details.reason || '—', multiline: true },
          {
            label: 'Rencana / Pengalihan Pekerjaan',
            value: request.details.workContinuationPlan || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'izin-sakit': {
      const isHrOnly =
        resolveIzinSakitApprovalMode(request.details.approvalMode) === 'hr-only';
      const absenceCodeDisplay = request.details.absenceCode?.trim()
        ? formatLeaveAbsenceCodeLabel(request.details.absenceCode)
        : '';
      return {
        sectionTitle: 'II. Rincian Permohonan Izin Sakit',
        rows: [
          { label: 'Jenis Izin Sakit', value: `${subtypeLabel}${attachmentSuffix}` || '—', strong: true },
          ...(absenceCodeDisplay
            ? [{ label: 'Kode Ketidakhadiran', value: absenceCodeDisplay, strong: true }]
            : []),
          {
            label: 'Versi Persetujuan & Cetak',
            value: isHrOnly
              ? 'Tanpa Tanda Tangan Atasan · Rekap HRD (4 Form / A4)'
              : 'Dengan Tanda Tangan Atasan (1 Form / A4)',
          },
          {
            label: 'Tanggal Mulai Sakit',
            value: request.details.startDate
              ? formatDateOnlyId(request.details.startDate)
              : isHrOnly
                ? 'Kosong (Untuk Dicetak)'
                : '—',
            tabular: true,
          },
          {
            label: 'Tanggal Selesai',
            value: request.details.endDate
              ? formatDateOnlyId(request.details.endDate)
              : isHrOnly
                ? 'Kosong (Untuk Dicetak)'
                : '—',
            tabular: true,
          },
          {
            label: 'Jumlah Hari Kerja',
            value:
              request.details.workingDays > 0
                ? `${formatWorkingDaysLabel(request.details.workingDays)} (acuan: ${workWeekSummary})`
                : isHrOnly
                  ? 'Kosong (Untuk Dicetak)'
                  : `${formatWorkingDaysLabel(request.details.workingDays)} (acuan: ${workWeekSummary})`,
            strong: true,
            tabular: true,
          },
          {
            label: 'Status Surat Dokter / Rawat Inap',
            value: isHrOnly
              ? 'Checklist Dikosongkan (Untuk Dicetak)'
              : [
                  request.details.hasDoctorNote ? 'Surat Dokter: Ada' : 'Surat Dokter: Tidak ada',
                  request.details.isInpatient ? 'Opname: Ya (Rawat Inap)' : 'Opname: Tidak',
                ].join(' · '),
          },
          { label: 'Catatan Surat Dokter / Lampiran', value: request.details.attachmentNote || '—' },
          {
            label: 'Keluhan / Keterangan Kesehatan',
            value: request.details.reason || (isHrOnly ? 'Kosong (Untuk Dicetak)' : '—'),
            multiline: true,
          },
        ],
        extraSectionTitle: 'III. Kontak dan Pengalihan Tugas',
        extraRows: [
          {
            label: 'Kontak yang Dapat Dihubungi',
            value: request.details.contactDuringAbsence || '—',
          },
          {
            label: 'Pekerjaan Dialihkan Kepada',
            value: request.details.handoverTo
              ? formatContractPersonName(request.details.handoverTo)
              : '—',
          },
          {
            label: 'Catatan Serah Terima',
            value: request.details.handoverNotes || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'izin-tidak-masuk-kerja': {
      const absenceCodeDisplay = request.details.absenceCode?.trim()
        ? formatLeaveAbsenceCodeLabel(request.details.absenceCode)
        : 'FD — Full Day (Izin Tidak Dibayar)';
      const effectiveIzinDates = resolveEffectiveLeaveDates({
        startDate: request.details.startDate || request.details.date,
        endDate: request.details.endDate || request.details.date,
        leaveDates: request.details.leaveDates,
      });
      const izinDays =
        typeof request.details.workingDays === 'number' &&
        request.details.workingDays > 0
          ? request.details.workingDays
          : effectiveIzinDates.length > 0
            ? effectiveIzinDates.length
            : 1;
      const izinDateText =
        effectiveIzinDates.length > 0
          ? formatLeaveExecutionDateText(
              effectiveIzinDates[0],
              effectiveIzinDates[effectiveIzinDates.length - 1],
              {
                format: 'display',
                separator: ' s/d ',
                leaveDates: effectiveIzinDates,
              },
            )
          : request.details.date || request.requestDate
            ? formatDateOnlyId(request.details.date || request.requestDate)
            : '—';
      return {
        sectionTitle: 'II. Rincian Izin Tidak Masuk Kerja',
        rows: [
          {
            label: 'Jenis Izin',
            value: `${subtypeLabel}${attachmentSuffix}` || '—',
            strong: true,
          },
          {
            label: 'Kode Ketidakhadiran',
            value: absenceCodeDisplay,
            strong: true,
          },
          {
            label: 'Status Pembayaran',
            value: 'Tidak dibayar perusahaan (Potongan Gaji)',
          },
          ...(request.details.customReasonLabel
            ? [
                {
                  label: 'Kategori / Keperluan Singkat',
                  value: request.details.customReasonLabel,
                  strong: true,
                },
              ]
            : []),
          {
            label: 'Pelaksanaan Izin Tidak Dibayar',
            value: izinDateText,
            tabular: true,
          },
          {
            label: 'Jumlah Hari Izin',
            value: `${String(izinDays).padStart(2, '0')} hk.`,
            strong: true,
          },
          ...(request.details.supervisorName
            ? [
                {
                  label: 'Atasan / Manager Penyetuju',
                  value: formatContractPersonName(request.details.supervisorName),
                },
              ]
            : []),
          ...(request.details.attachmentNote
            ? [
                {
                  label: 'Catatan Lampiran / Pendukung',
                  value: request.details.attachmentNote,
                },
              ]
            : []),
          {
            label: 'Alasan Tidak Masuk Kerja (Manual)',
            value: request.details.reason || '—',
            multiline: true,
          },
          {
            label: 'TTD Pemohon',
            value: request.details.employeeSignatureDataUrl
              ? 'Terpasang (otomatis tercetak di kolom Pemohon)'
              : 'Belum dipasang (kolom kosong untuk tanda tangan manual)',
          },
          ...(request.signatureConfig?.approverSignatureDataUrl
            ? [
                {
                  label: 'TTD Menyetujui',
                  value: 'Terpasang (otomatis tercetak di kolom Persetujuan)',
                },
              ]
            : []),
        ],
        extraSectionTitle: 'III. Kontak dan Pengalihan Tugas',
        extraRows: [
          {
            label: 'Kontak yang Dapat Dihubungi',
            value: request.details.contactDuringAbsence || '—',
          },
          {
            label: 'Pekerjaan Dialihkan Kepada',
            value: request.details.handoverTo
              ? formatContractPersonName(request.details.handoverTo)
              : '—',
          },
          {
            label: 'Catatan Serah Terima',
            value: request.details.handoverNotes || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'pengajuan-tali-asih': {
      const attachedLabels = (request.details.attachedDocs ?? [])
        .map(
          (code) =>
            TALI_ASIH_ATTACHMENT_OPTIONS.find((opt) => opt.code === code)?.label ?? code,
        )
        .filter(Boolean)
        .join(', ');

      return {
        sectionTitle: 'II. Rincian Pengajuan Tali Asih',
        rows: [
          { label: 'Kategori Tali Asih', value: `${subtypeLabel}${attachmentSuffix}` || '—', strong: true },
          {
            label: 'Tanggal Kejadian / Peristiwa',
            value: request.details.eventDate ? formatDateOnlyId(request.details.eventDate) : '—',
            tabular: true,
          },
          { label: 'Hubungan / Penerima Manfaat', value: request.details.recipientRelation || '—' },
          {
            label: 'Nominal Pengajuan / Estimasi',
            value: formatNominalTaliAsih(request.details.requestedAmount),
            tabular: true,
          },
          ...(attachedLabels
            ? [{ label: 'Fotokopi Lampiran', value: attachedLabels }]
            : []),
          { label: 'Catatan Dokumen Pendukung', value: request.details.attachmentNote || '—' },
          { label: 'Keterangan Pengajuan', value: request.details.reason || '—', multiline: true },
        ],
      };
    }

    case 'lupa-absen': {
      const entries = Array.isArray(request.details.entries)
        ? request.details.entries.filter(
            (row) =>
              row.employeeName.trim() ||
              row.checkInTime?.trim() ||
              row.checkOutTime?.trim() ||
              row.shift?.trim() ||
              row.keterangan?.trim(),
          )
        : [];
      const companySubtitle =
        request.details.companySubtitle?.trim() || 'PT DEXTONE LEMINDO';
      const departmentLabel =
        request.details.departmentLabel?.trim() ||
        request.employee.department.trim() ||
        '—';
      const supervisorTitle =
        request.details.supervisorTitle?.trim() || '....... Manager';
      const formatDotTime = (raw?: string) =>
        raw?.trim() ? raw.trim().replace(':', '.') : '—';

      if (Array.isArray(request.details.entries)) {
        const entrySummary =
          entries.length > 0
            ? entries
                .map((row, idx) => {
                  const name = row.employeeName.trim()
                    ? formatContractPersonName(row.employeeName)
                    : '(Kosong)';
                  const timePart = [
                    row.checkInTime?.trim()
                      ? `Masuk ${formatDotTime(row.checkInTime)}`
                      : '',
                    row.checkOutTime?.trim()
                      ? `Keluar ${formatDotTime(row.checkOutTime)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(', ');
                  const shiftPart = row.shift?.trim()
                    ? `Shift ${row.shift.trim()}`
                    : '';
                  const notePart = row.keterangan?.trim() ?? '';
                  return `${idx + 1}. ${name} — ${[timePart, shiftPart, notePart].filter(Boolean).join(' · ') || '—'}`;
                })
                .join('\n')
            : 'Formulir siap cetak kosong (9 baris tabel).';

        return {
          sectionTitle: 'II. Rincian Laporan Karyawan Lupa/ Tidak Absen (PMPI-HRD-FRM-01-006)',
          rows: [
            { label: 'Nama Perusahaan', value: companySubtitle, strong: true },
            {
              label: 'Hari / Tanggal',
              value: request.details.date ? formatDateOnlyId(request.details.date) : '—',
              tabular: true,
            },
            { label: 'Dept./ Bagian', value: departmentLabel },
            { label: 'Mengetahui Atasan', value: supervisorTitle },
            {
              label: `Daftar Karyawan (${entries.length} baris terisi)`,
              value: entrySummary,
              multiline: true,
            },
          ],
        };
      }

      return {
        sectionTitle: 'II. Rincian Laporan Karyawan Lupa/ Tidak Absen (PMPI-HRD-FRM-01-006)',
        rows: [
          { label: 'Jenis Klarifikasi', value: subtypeLabel || '—', strong: true },
          {
            label: 'Hari / Tanggal',
            value: request.details.date ? formatDateOnlyId(request.details.date) : '—',
            tabular: true,
          },
          { label: 'Dept./ Bagian', value: departmentLabel },
          {
            label: 'Jam Masuk',
            value: formatDotTime(request.details.actualInTime),
            tabular: true,
          },
          {
            label: 'Jam Keluar',
            value: formatDotTime(request.details.actualOutTime),
            tabular: true,
          },
          { label: 'Keterangan', value: request.details.reason || '—', multiline: true },
        ],
      };
    }

    case 'dispensasi-karyawan': {
      const isManual = request.details.typeCode === 'DISPENSASI_MANUAL';
      const emptyLabel = isManual ? 'Kosong (Siap Tulis Tangan)' : '—';
      const jenisLabel =
        request.details.typeCode === 'DISPENSASI_TERLAMBAT_DATANG'
          ? 'Terlambat Masuk'
          : request.details.typeCode === 'DISPENSASI_PULANG_CEPAT'
            ? 'Pulang Cepat'
            : request.details.typeCode === 'DISPENSASI_LUPA_ABSEN_MASUK'
              ? 'Lupa Presensi Masuk'
              : request.details.typeCode === 'DISPENSASI_LUPA_ABSEN_PULANG'
                ? 'Lupa Presensi Pulang'
                : request.details.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK'
                  ? 'Tidak Bisa Presensi Masuk'
                  : request.details.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG'
                    ? 'Tidak Bisa Presensi Pulang'
                    : isManual
                      ? 'Kosong (Template Cetak)'
                      : 'Lupa melakukan absensi masuk/pulang (ICC)';
      return {
        sectionTitle: 'II. Form Permohonan Dispensasi Absensi',
        rows: [
          { label: 'Jenis Dispensasi', value: jenisLabel, strong: true },
          ...(subtypeLabel && !isManual
            ? [{ label: 'Sub-jenis', value: subtypeLabel }]
            : []),
          ...(isManual && request.details.manualPresensiType
            ? [
                {
                  label: 'Jenis Tidak Melakukan Presensi',
                  value: request.details.manualPresensiType,
                },
              ]
            : []),
          {
            label: 'Tanggal Kejadian',
            value: request.details.date ? formatDateOnlyId(request.details.date) : emptyLabel,
            tabular: true,
          },
          ...(request.details.scheduledStartTime
            ? [
                {
                  label: 'Jadwal Masuk',
                  value: `${request.details.scheduledStartTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.actualInTime
            ? [
                {
                  label: 'Jam Masuk Tercatat',
                  value: `${request.details.actualInTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.scheduledEndTime
            ? [
                {
                  label: 'Jadwal Pulang',
                  value: `${request.details.scheduledEndTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.actualOutTime
            ? [
                {
                  label: 'Jam Pulang Tercatat',
                  value: `${request.details.actualOutTime} WIB`,
                  tabular: true,
                },
              ]
            : []),
          ...(request.details.witnessName
            ? [
                {
                  label: 'Saksi yang Mengetahui',
                  value: formatContractPersonName(request.details.witnessName),
                },
              ]
            : []),
          ...(request.details.attachmentNote
            ? [{ label: 'Bukti / Dokumen Pendukung', value: request.details.attachmentNote }]
            : []),
          {
            label: 'Keterangan / Alasan Pengajuan',
            value: request.details.reason || emptyLabel,
            multiline: true,
          },
          {
            label: 'TTD Karyawan',
            value: request.details.employeeSignatureDataUrl
              ? 'Terpasang (otomatis tercetak di kolom Diajukan oleh)'
              : 'Belum dipasang (kolom kosong untuk tanda tangan manual)',
          },
        ],
      };
    }

    case 'surat-perintah':
      return {
        sectionTitle: 'II. Rincian Surat Perintah Kerja / Penugasan',
        rows: [
          { label: 'Jenis Surat Perintah', value: subtypeLabel || '—', strong: true },
          {
            label: 'Pemberi Perintah',
            value: request.details.issuerName
              ? [
                  formatContractPersonName(request.details.issuerName),
                  request.details.issuerTitle ? `(${request.details.issuerTitle})` : '',
                ]
                  .filter(Boolean)
                  .join(' ')
              : '—',
          },
          { label: 'Lokasi Penugasan', value: request.details.location || '—', strong: true },
          {
            label: 'Tanggal Mulai',
            value: request.details.startDate ? formatDateOnlyId(request.details.startDate) : '—',
            tabular: true,
          },
          {
            label: 'Tanggal Selesai',
            value: request.details.endDate ? formatDateOnlyId(request.details.endDate) : '—',
            tabular: true,
          },
          ...(request.details.startTime || request.details.endTime
            ? [
                {
                  label: 'Jam Penugasan',
                  value: `${request.details.startTime || '....'} WIB s/d ${request.details.endTime || '....'} WIB`,
                  tabular: true,
                },
              ]
            : []),
          {
            label: 'Durasi Penugasan',
            value: `${formatWorkingDaysLabel(request.details.workingDays)} (acuan: ${workWeekSummary})`,
            tabular: true,
          },
          { label: 'Instruksi / Uraian Tugas', value: request.details.reason || '—', multiline: true },
          {
            label: 'Fasilitas / Catatan Akomodasi',
            value: request.details.transportNote || '—',
          },
        ],
      };

    case 'permohonan-tenaga-kerja': {
      const empTypeLabel =
        PTK_EMPLOYMENT_TYPE_OPTIONS.find(
          (opt) => opt.code === request.details.employmentType,
        )?.label ?? '';

      return {
        sectionTitle: 'II. Rincian Kebutuhan Tenaga Kerja',
        rows: [
          { label: 'Kategori Kebutuhan', value: subtypeLabel || '—', strong: true },
          { label: 'Jabatan yang Dibutuhkan', value: request.details.requestedPosition || '—', strong: true },
          {
            label: 'Departemen & Bagian',
            value:
              [request.details.targetDepartment, request.details.division]
                .filter(Boolean)
                .join(' / ') || '—',
          },
          {
            label: 'Jumlah Kebutuhan',
            value: `${request.details.headcount} orang`,
            strong: true,
            tabular: true,
          },
          {
            label: 'Target Tanggal Bergabung',
            value: request.details.targetJoinDate ? formatDateOnlyId(request.details.targetJoinDate) : '—',
            tabular: true,
          },
          ...(request.details.grade || empTypeLabel || request.details.workLocation
            ? [
                {
                  label: 'Grade / Hubungan Kerja / Lokasi',
                  value: [
                    request.details.grade ? `Grade ${request.details.grade}` : '',
                    empTypeLabel,
                    request.details.workLocation ?? '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                },
              ]
            : []),
          ...(request.details.replacedEmployeeName
            ? [
                {
                  label: 'Karyawan yang Digantikan',
                  value: [
                    formatContractPersonName(request.details.replacedEmployeeName),
                    request.details.replacedEmployeeResignDate
                      ? `(berhenti ${formatDateOnlyId(request.details.replacedEmployeeResignDate)})`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' '),
                },
              ]
            : []),
          {
            label: 'Status Man Power Planning (MPP)',
            value:
              request.details.isMpp === false
                ? `Tidak sesuai MPP${request.details.mppNote ? ` — ${request.details.mppNote}` : ''}`
                : 'Sesuai MPP',
          },
          {
            label: 'Pendidikan, Pengalaman & Kualifikasi',
            value:
              [
                request.details.education ? `Pendidikan: ${request.details.education}` : '',
                request.details.experience ? `Pengalaman: ${request.details.experience}` : '',
                request.details.skills ? `Skill: ${request.details.skills}` : '',
                request.details.qualifications ?? '',
              ]
                .filter(Boolean)
                .join('\n') || '—',
            multiline: true,
          },
          {
            label: 'Latar Belakang / Alasan Permintaan',
            value: request.details.reason || '—',
            multiline: true,
          },
        ],
      };
    }

    case 'mutasi-demosi':
      return {
        sectionTitle: 'II. Rincian Usulan Mutasi / Promosi / Demosi',
        rows: [
          {
            label: 'Jenis Perubahan & Kategori',
            value: [
              `${subtypeLabel}${attachmentSuffix}` || '—',
              request.details.employeeCategory === 'ALIH_DAYA'
                ? 'Karyawan Alih Daya'
                : 'Karyawan PMPI',
            ].join(' · '),
            strong: true,
          },
          {
            label: 'Tanggal Efektif Perubahan',
            value: request.details.effectiveDate ? formatDateOnlyId(request.details.effectiveDate) : '—',
            tabular: true,
          },
          { label: 'Jabatan Baru yang Diusulkan', value: request.details.newPosition || '—', strong: true },
          { label: 'Departemen / Unit Baru', value: request.details.newDepartment || '—' },
          ...(request.details.currentSite || request.details.newSite
            ? [
                {
                  label: 'Site (Saat Ini -> Usulan)',
                  value: `${request.details.currentSite || '—'} -> ${request.details.newSite || '—'}`,
                },
              ]
            : []),
          ...(request.details.currentGrade || request.details.newGrade
            ? [
                {
                  label: 'Grade (Saat Ini -> Usulan)',
                  value: `${request.details.currentGrade || '—'} -> ${request.details.newGrade || '—'}`,
                },
              ]
            : []),
          ...(request.details.currentStatus || request.details.newStatus
            ? [
                {
                  label: 'Status (Saat Ini -> Usulan)',
                  value: `${request.details.currentStatus || '—'} -> ${request.details.newStatus || '—'}`,
                },
              ]
            : []),
          { label: 'Dasar Pertimbangan / Alasan', value: request.details.reason || '—', multiline: true },
          ...(request.details.evaluationResult
            ? [
                {
                  label: 'Hasil Evaluasi Kinerja',
                  value: request.details.evaluationResult,
                  multiline: true,
                },
              ]
            : []),
        ],
      };

    case 'surat-peringatan': {
      const summonStatusLabel = resolveHrgaSummonStatusLabel(
        request.details.summonToHrga,
        request.details.summonScheduleNote,
      );
      return {
        sectionTitle: 'II. Rincian Permintaan Penerbitan Surat Peringatan',
        rows: [
          { label: 'Tingkat Surat Peringatan', value: `${subtypeLabel}${attachmentSuffix}` || '—', strong: true },
          {
            label: 'Tanggal Kejadian / Pelanggaran',
            value: request.details.incidentDate ? formatDateOnlyId(request.details.incidentDate) : '—',
            tabular: true,
          },
          {
            label: 'Tanggal Mulai Berlaku SP',
            value: request.details.effectiveDate
              ? formatDateOnlyId(request.details.effectiveDate)
              : 'Menunggu penerbitan resmi HRGA',
            tabular: true,
          },
          {
            label: 'Atasan Langsung',
            value: request.details.requesterName
              ? formatContractPersonName(request.details.requesterName)
              : '—',
          },
          {
            label: 'Kronologi & Uraian Pelanggaran',
            value: request.details.reason || '—',
            multiline: true,
          },
          {
            label: 'Tindak Lanjut / Pembinaan yang Diharapkan',
            value: request.details.correctiveAction || '—',
            multiline: true,
          },
          ...(summonStatusLabel
            ? [
                {
                  label: 'Pemanggilan Menghadap HRGA',
                  value: summonStatusLabel,
                  strong: true,
                },
              ]
            : []),
        ],
      };
    }

    case 'surat-pengunduran-diri':
      return {
        sectionTitle: 'II. Rincian Surat Pengunduran Diri (Tanpa Kop Surat)',
        rows: [
          { label: 'Jenis Pengunduran Diri', value: subtypeLabel, strong: true },
          { label: 'Kepada / Tujuan', value: request.details.recipientTitle || 'HRGA Department / Pimpinan' },
          {
            label: 'Tanggal Efektif / Hari Terakhir Bekerja',
            value: formatDateOnlyId(request.details.effectiveDate),
            tabular: true,
          },
          ...(request.details.reason
            ? [{ label: 'Alasan Pengunduran Diri', value: request.details.reason, multiline: true }]
            : []),
        ],
      };
    }
  })();

  if (
    request.category !== 'surat-umum' &&
    request.category !== 'internal-memo' &&
    request.category !== 'surat-pemberitahuan' &&
    supportsCustomTembusan(request.category) &&
    request.ccList?.trim()
  ) {
    return {
      ...model,
      rows: [
        ...model.rows,
        {
          label: 'Tembusan',
          value: request.ccList.trim(),
          multiline: true,
        },
      ],
    };
  }

  return model;
}

export function DetailRowsTable({ rows }: { rows: PreviewDetailRow[] }) {
  return (
    <table className="w-full mt-2 text-sm border-collapse">
      <tbody>
        {rows.map((row) => (
          <tr key={row.label} className="border-b border-[#e5e7eb]">
            <th
              scope="row"
              className="w-[38%] py-2 pr-4 text-left font-normal text-[#4b5563] align-top"
            >
              {row.label}
            </th>
            <td
              className={`py-2 text-[#111827] [overflow-wrap:anywhere] ${
                row.strong ? 'font-medium' : ''
              } ${row.tabular ? 'tabular-nums' : ''} ${
                row.multiline ? 'whitespace-pre-wrap leading-relaxed' : ''
              }`}
            >
              {row.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
