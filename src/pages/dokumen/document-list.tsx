import { Link } from 'react-router';
import { Button, LinkButton } from '../../components/button';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import type { SubmissionCategory } from '../../data/schemas/submission-type-schema';
import {
  buildDocumentDetailPath,
  buildDocumentEditPath,
} from '../../features/documents/document-route-slugs';
import { resolveDocumentSubtypeLabel } from '../../features/documents/document-service';
import {
  calculateInterviewScoreSummary,
  formatInterviewRecommendationLabel,
} from '../../features/documents/interview-checklist';
import { formatPeriodMonthId } from '../../features/documents/daily-checklist';
import {
  calculateDailyReportSummary,
  formatDailyReportPeriodLabel,
} from '../../features/documents/daily-report';
import {
  calculateNotulensiSummary,
  getNotulensiLabels,
} from '../../features/documents/notulensi';
import {
  formatCompactLeaveDatesLabel,
  resolveIzinSakitApprovalMode,
} from '../../features/documents/umum-form-helpers';
import { formatSuratTeguranIncidentDateSpan } from '../../features/documents/surat-teguran-helpers';
import { resolveSpHrgaLevelMeta } from '../../features/documents/surat-peringatan-hrga-helpers';
import { formatContractPersonName } from '../../features/employees/employee-proper-case';
import { formatDateOnlyId } from '../../lib/date-only';
import {
  formatDateRangeId,
  formatIsoTimestampId,
  formatLeaveStatusLabel,
  formatWorkingDaysLabel,
} from '../../lib/formatters';
import { formatDurationMinutesId } from '../../lib/time-range';

export interface DocumentListProps {
  category?: SubmissionCategory;
  items: readonly SubmissionRequest[];
  subtypeLabelMap: ReadonlyMap<string, string>;
  categoryLabelMap?: ReadonlyMap<SubmissionCategory, string>;
  linkFrom?: 'riwayat' | 'draft';
  timeZone?: string;
  onRequestDelete: (request: SubmissionRequest) => void;
}

export function summarizeDocumentMeta(item: SubmissionRequest): {
  primary: string;
  secondary: string;
} {
  switch (item.category) {
    case 'surat-pkwt': {
      const isPermanent = item.details.contractType === 'PKWTT';
      const label = isPermanent ? 'PKWTT (Waktu Tidak Tertentu)' : 'PKWT Baru';
      return {
        primary:
          item.details.endDate
            ? formatDateRangeId(item.details.startDate, item.details.endDate)
            : `Mulai ${formatDateOnlyId(item.details.startDate)}`,
        secondary: item.details.contractNumber
          ? `${label} · No. ${item.details.contractNumber}`
          : `${label} (Dokumen Hukum)`,
      };
    }
    case 'surat-offering':
      return {
        primary: `Bergabung ${formatDateOnlyId(item.details.targetJoinDate)}`,
        secondary:
          [item.details.baseSalary, item.details.workLocation].filter(Boolean).join(' · ') ||
          (item.details.letterNumber ? `No. ${item.details.letterNumber}` : 'Penawaran Kerja'),
      };
    case 'pakta-integritas':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary:
          'Etika Usaha dan Pedoman Perilaku PT Putra Mandiri Perkasa Indonesia',
      };
    case 'perjanjian-kerahasiaan':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary: item.details.letterNumber
          ? `No. ${item.details.letterNumber}`
          : 'Perjanjian Kerahasiaan (NDA)',
      };
    case 'pb-kompensasi':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary:
          item.details.compensationAmount ||
          item.details.compensationSummary ||
          (item.details.letterNumber
            ? `No. ${item.details.letterNumber}`
            : 'Perjanjian Bersama Kompensasi'),
      };
    case 'surat-phk':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary:
          item.details.compensationSummary ||
          (item.details.letterNumber
            ? `No. ${item.details.letterNumber}`
            : 'Perjanjian Bersama PHK'),
      };
    case 'pb-pengakhiran':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary: item.details.letterNumber
          ? `No. ${item.details.letterNumber}`
          : 'PB Pengakhiran PHK',
      };
    case 'risalah-bipartite':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary: item.details.meetingTime || 'Risalah Perundingan Bipartit',
      };
    case 'sk-kerja':
      return {
        primary: `Aktif sejak ${formatDateOnlyId(item.details.joinDate)}`,
        secondary: item.details.purpose,
      };
    case 'surat-referensi':
      return {
        primary: formatDateRangeId(item.details.joinDate, item.details.endDate),
        secondary: item.details.purpose || item.details.reason,
      };
    case 'surat-teguran':
      return {
        primary: formatSuratTeguranIncidentDateSpan(
          item.details.incidentEntries,
          item.details.incidentDate,
        ),
        secondary: item.details.letterNumber
          ? `No. ${item.details.letterNumber} · ${item.details.violationSummary}`
          : item.details.violationSummary,
      };
    case 'surat-peringatan-hrga': {
      const level = resolveSpHrgaLevelMeta(item.details.typeCode);
      return {
        primary: [
          level.shortCode,
          item.details.letterNumber ? `No. ${item.details.letterNumber}` : '',
          formatDateOnlyId(item.requestDate),
        ]
          .filter(Boolean)
          .join(' · '),
        secondary: item.details.violationBasis || item.details.chronology,
      };
    }
    case 'surat-umum':
    case 'internal-memo':
    case 'surat-pemberitahuan':
      return {
        primary: item.details.letterSubject,
        secondary: [
          item.details.letterNumber ? `No. ${item.details.letterNumber}` : '',
          `Kepada: ${item.details.recipientName}`,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    case 'form-checklist': {
      const checkedCount = item.details.checklistItems.filter((entry) => entry.checked).length;
      return {
        primary: `Bergabung ${formatDateOnlyId(item.details.joinDate)}`,
        secondary: `${checkedCount} / ${item.details.checklistItems.length} dokumen lengkap`,
      };
    }
    case 'checklist-interview': {
      const summary = calculateInterviewScoreSummary(item.details.criteriaItems);
      const recLabel = formatInterviewRecommendationLabel(
        item.details.hrRecommendation,
        true,
      );
      return {
        primary: `Interview ${formatDateOnlyId(item.requestDate)} · ${item.details.interviewMethod || 'Tatap Muka'}`,
        secondary: `${recLabel} · ${summary.answeredCount}/${summary.totalCount} poin${
          summary.answeredCount > 0
            ? ` (A:${summary.countA} B:${summary.countB} C:${summary.countC})`
            : ''
        }`,
      };
    }
    case 'checklist-daily': {
      const totalChecks = item.details.tasks.reduce(
        (acc, task) => acc + (task.checkedDates?.length ?? task.checkedDays.length),
        0,
      );
      const periodLabel =
        item.details.startDate && item.details.endDate
          ? formatDateRangeId(item.details.startDate, item.details.endDate)
          : formatPeriodMonthId(item.details.periodMonth);
      return {
        primary: `Periode ${periodLabel}`,
        secondary: `${item.details.tasks.length} aktivitas harian · ${totalChecks} centang tercatat`,
      };
    }
    case 'notulensi': {
      const labels = getNotulensiLabels(item.details.typeCode);
      const summary = calculateNotulensiSummary({
        participants: item.details.participants,
        discussionItems: item.details.discussionItems,
        actionItems: item.details.actionItems,
      });
      return {
        primary: item.details.title || labels.subtypeShortLabel,
        secondary: [
          formatDateOnlyId(item.details.eventDate || item.requestDate),
          item.details.letterNumber ? `No. ${item.details.letterNumber}` : '',
          `${summary.totalParticipants} peserta · ${summary.totalDiscussions} poin${summary.totalActions > 0 ? ` · ${summary.totalActions} tindak lanjut` : ''}`,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'daily-report': {
      const periodLabel = formatDailyReportPeriodLabel({
        typeCode: item.details.typeCode,
        reportDate: item.details.reportDate || item.requestDate,
        startDate: item.details.startDate,
        endDate: item.details.endDate,
        shortMonth: true,
      });
      const summary = calculateDailyReportSummary(item.details.entries);
      return {
        primary: periodLabel,
        secondary: [
          `${summary.selesai}/${summary.activeTotal} selesai (${summary.completionPercent}%)`,
          summary.proses > 0 ? `${summary.proses} proses` : '',
          item.details.sourceChecklistNumber
            ? `Sumber: ${item.details.sourceChecklistNumber}`
            : '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'permohonan-cuti': {
      const isCalendarUnit = item.details.dayUnit === 'k';
      const calendarDays =
        typeof item.details.calendarDays === 'number' && item.details.calendarDays > 0
          ? item.details.calendarDays
          : undefined;
      const dayText =
        isCalendarUnit && calendarDays
          ? `${calendarDays} hari kalender (k.)`
          : formatWorkingDaysLabel(item.details.workingDays);
      const attachmentCount = item.details.attachments?.length ?? 0;
      const codeLabel = item.details.absenceCode?.trim() || '';
      return {
        primary: formatCompactLeaveDatesLabel({
          startDate: item.details.startDate,
          endDate: item.details.endDate,
          leaveDates: item.details.leaveDates,
        }),
        secondary: [
          dayText,
          codeLabel,
          attachmentCount > 0 ? `${attachmentCount} lampiran` : '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'dispensasi-karyawan': {
      const inLabel = item.details.actualInTime ? `Masuk ${item.details.actualInTime}` : '';
      const outLabel = item.details.actualOutTime ? `Pulang ${item.details.actualOutTime}` : '';
      const isManual = item.details.typeCode === 'DISPENSASI_MANUAL';
      return {
        primary: item.details.date
          ? formatDateOnlyId(item.details.date)
          : 'Template Kosong',
        secondary:
          [inLabel, outLabel].filter(Boolean).join(' · ') ||
          (isManual
            ? 'Siap cetak & diisi tulisan tangan'
            : 'Dispensasi kehadiran (< 1 hari)'),
      };
    }
    case 'izin-sakit': {
      const isHrOnly =
        resolveIzinSakitApprovalMode(item.details.approvalMode) === 'hr-only';
      if (isHrOnly && !item.details.startDate) {
        return {
          primary: 'Cetak Kosong (6 Form / A4)',
          secondary: 'Rekap HRD · Tanpa Tanda Tangan · Checklist Kosong',
        };
      }
      const modeLabel = isHrOnly ? 'Rekap HRD (6/A4)' : '';
      const codeLabel = item.details.absenceCode?.trim() || '';
      return {
        primary: formatDateRangeId(item.details.startDate, item.details.endDate),
        secondary: [formatWorkingDaysLabel(item.details.workingDays), codeLabel, modeLabel]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'izin-tidak-masuk-kerja':
      return {
        primary: formatDateOnlyId(item.details.date || item.requestDate),
        secondary: [
          '1 hari',
          item.details.absenceCode?.trim() || '',
          item.details.customReasonLabel || item.details.reason,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    case 'izin-masuk-terlambat':
      return {
        primary: formatDateOnlyId(item.details.date),
        secondary: [
          `Perkiraan tiba pukul ${item.details.arrivalTime} WIB`,
          item.details.absenceCode?.trim() || '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
    case 'izin-keluar': {
      const timeSummary = item.details.endTime
        ? `${item.details.startTime}–${item.details.endTime}${
            item.details.durationMinutes
              ? ` (${formatDurationMinutesId(item.details.durationMinutes)})`
              : ''
          }`
        : `Pukul ${item.details.startTime} WIB`;
      return {
        primary: formatDateOnlyId(item.details.date),
        secondary: [
          timeSummary,
          item.details.absenceCode?.trim() || '',
          item.details.destination || '',
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'pengajuan-tali-asih':
      return {
        primary: formatDateOnlyId(item.details.eventDate),
        secondary: item.details.requestedAmount
          ? `${item.details.recipientRelation} · ${item.details.requestedAmount}`
          : item.details.recipientRelation,
      };
    case 'lupa-absen': {
      if (Array.isArray(item.details.entries)) {
        const filledCount = item.details.entries.filter(
          (row) =>
            row.employeeName.trim() ||
            row.checkInTime?.trim() ||
            row.checkOutTime?.trim() ||
            row.shift?.trim() ||
            row.keterangan?.trim(),
        ).length;
        const dept = item.details.departmentLabel?.trim();
        return {
          primary: item.details.date ? formatDateOnlyId(item.details.date) : 'Tanggal kosong',
          secondary: [
            filledCount > 0 ? `${filledCount} baris terisi` : 'Siap cetak kosong (9 baris)',
            dept ? `Dept. ${dept}` : '',
          ]
            .filter(Boolean)
            .join(' · '),
        };
      }
      const inLabel = item.details.actualInTime
        ? `Masuk ${item.details.actualInTime.replace(':', '.')}`
        : '';
      const outLabel = item.details.actualOutTime
        ? `Keluar ${item.details.actualOutTime.replace(':', '.')}`
        : '';
      return {
        primary: formatDateOnlyId(item.details.date),
        secondary: [inLabel, outLabel].filter(Boolean).join(' · ') || 'Laporan lupa absen',
      };
    }
    case 'surat-perintah':
      return {
        primary: formatDateRangeId(item.details.startDate, item.details.endDate),
        secondary: `${item.details.location} · ${formatWorkingDaysLabel(
          item.details.workingDays,
        )}`,
      };
    case 'permohonan-tenaga-kerja':
      return {
        primary: `${item.details.requestedPosition} (${item.details.headcount} orang)`,
        secondary: `${item.details.targetDepartment} · Target ${formatDateOnlyId(
          item.details.targetJoinDate,
        )}`,
      };
    case 'mutasi-demosi':
      return {
        primary: formatDateOnlyId(item.details.effectiveDate),
        secondary: `${item.details.newPosition} · ${item.details.newDepartment}`,
      };
    case 'surat-peringatan':
      return {
        primary: formatDateOnlyId(item.details.incidentDate),
        secondary: item.details.requesterName?.trim()
          ? `Atasan: ${formatContractPersonName(item.details.requesterName)}`
          : 'Permintaan penerbitan SP',
      };
    case 'surat-pengunduran-diri':
      return {
        primary: `Efektif ${formatDateOnlyId(item.details.effectiveDate)}`,
        secondary: item.details.reason?.trim() || 'Tanpa kop surat',
      };
  }
}

export function DocumentList({
  category,
  items,
  subtypeLabelMap,
  categoryLabelMap,
  linkFrom,
  timeZone,
  onRequestDelete,
}: DocumentListProps) {
  const showCategory = Boolean(categoryLabelMap);
  const linkState = linkFrom ? { from: linkFrom } : undefined;

  return (
    <>
      {/* Desktop / Tablet Table */}
      <div className="hidden md:block bg-surface border border-border-base rounded-lg overflow-x-auto">
        <table className="w-full text-left text-sm border-collapse">
          <thead>
            <tr className="border-b border-border-base bg-surface-subtle text-xs font-semibold text-ink-secondary">
              <th scope="col" className="px-4 py-3">
                Karyawan &amp; Referensi
              </th>
              <th scope="col" className="px-4 py-3 whitespace-nowrap">
                {showCategory ? 'Dokumen & Jenis' : 'Jenis'}
              </th>
              <th scope="col" className="px-4 py-3">
                Jadwal &amp; Rincian
              </th>
              <th scope="col" className="px-4 py-3 whitespace-nowrap">
                {showCategory ? 'Status & Waktu' : 'Status'}
              </th>
              <th scope="col" className="px-4 py-3 text-right whitespace-nowrap">
                Tindakan
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-base">
            {items.map((item) => {
              const targetCategory = category ?? item.category;
              const categoryLabel = categoryLabelMap?.get(item.category);
              const typeLabel = resolveDocumentSubtypeLabel(item, subtypeLabelMap);
              const isDraft = item.status === 'draft';
              const meta = summarizeDocumentMeta(item);
              const detailPath = buildDocumentDetailPath(targetCategory, item.id);
              const editPath = buildDocumentEditPath(targetCategory, item.id);

              return (
                <tr
                  key={item.id}
                  className="hover:bg-surface-subtle transition-colors duration-150"
                >
                  <td className="px-4 py-3.5 align-top">
                    <Link
                      to={detailPath}
                      state={linkState}
                      className="font-semibold text-ink hover:text-brand hover:underline"
                    >
                      {item.category === 'lupa-absen' &&
                      Array.isArray(item.details.entries)
                        ? (() => {
                            const named = item.details.entries
                              .map((row) => row.employeeName.trim())
                              .filter(Boolean);
                            if (named.length === 1) {
                              return formatContractPersonName(named[0]);
                            }
                            if (named.length > 1) {
                              return `${formatContractPersonName(named[0])} (+${named.length - 1} karyawan)`;
                            }
                            const dept = item.details.departmentLabel?.trim();
                            return dept
                              ? `Dept. ${dept} (Siap Cetak)`
                              : 'Formulir Kosong — Lupa Absen';
                          })()
                        : item.employee.fullName.trim()
                          ? formatContractPersonName(item.employee.fullName)
                          : item.category === 'internal-memo' ||
                              item.category === 'surat-pemberitahuan'
                            ? item.details.recipientName?.trim() || 'Seluruh Karyawan'
                            : item.category === 'dispensasi-karyawan'
                              ? 'Formulir Manual — Dispensasi'
                              : item.category === 'lupa-absen'
                                ? 'Formulir Kosong — Lupa Absen'
                                : 'Formulir Kosong — Rekap HRD'}
                    </Link>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      {item.category === 'lupa-absen' &&
                      Array.isArray(item.details.entries)
                        ? `${item.details.companySubtitle?.trim() || 'PT DEXTONE LEMINDO'} · ${item.details.departmentLabel?.trim() || 'Semua Bagian'}`
                        : item.employee.fullName.trim()
                          ? `${item.employee.position} · ${item.employee.department}`
                          : item.category === 'internal-memo'
                            ? `Sebaran Umum Internal · ${item.details.senderUnit?.trim() || 'HRGA Department'}`
                            : item.category === 'surat-pemberitahuan'
                              ? 'Sebaran Umum Internal'
                              : item.category === 'dispensasi-karyawan'
                                ? 'Cetak Kosong · Masuk & Pulang WIB'
                                : item.category === 'lupa-absen'
                                  ? 'PMPI-HRD-FRM-01-006 · Laporan Kolektif'
                                  : '6 Formulir / 1 Lembar A4 (Cetak)'}
                    </p>
                    <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                      {item.documentNumber}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    {categoryLabel ? (
                      <>
                        <p className="font-medium text-ink">{categoryLabel}</p>
                        {typeLabel !== categoryLabel ? (
                          <p className="text-xs text-ink-muted mt-0.5">{typeLabel}</p>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-ink">{typeLabel}</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 align-top tabular-nums">
                    <p className="text-ink">{meta.primary}</p>
                    <p className="text-xs text-ink-muted mt-0.5 [overflow-wrap:anywhere] line-clamp-2">
                      {meta.secondary}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 align-top text-ink-secondary whitespace-nowrap">
                    <p>{formatLeaveStatusLabel(item.status)}</p>
                    {showCategory ? (
                      <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                        {formatIsoTimestampId(item.updatedAt, timeZone)}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-1">
                      <LinkButton
                        to={detailPath}
                        state={linkState}
                        variant="secondary"
                        size="sm"
                      >
                        Lihat
                      </LinkButton>
                      {isDraft ? (
                        <>
                          <LinkButton
                            to={editPath}
                            state={linkState}
                            variant="tertiary"
                            size="sm"
                          >
                            Ubah
                          </LinkButton>
                          <Button
                            variant="tertiary"
                            size="sm"
                            aria-label={`Hapus draf ${item.documentNumber}`}
                            onClick={() => onRequestDelete(item)}
                            className="text-danger hover:bg-danger-soft hover:text-danger"
                          >
                            Hapus
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Stacked List */}
      <div className="md:hidden bg-surface border border-border-base rounded-lg divide-y divide-border-base">
        {items.map((item) => {
          const targetCategory = category ?? item.category;
          const categoryLabel = categoryLabelMap?.get(item.category);
          const typeLabel = resolveDocumentSubtypeLabel(item, subtypeLabelMap);
          const isDraft = item.status === 'draft';
          const meta = summarizeDocumentMeta(item);
          const detailPath = buildDocumentDetailPath(targetCategory, item.id);
          const editPath = buildDocumentEditPath(targetCategory, item.id);

          return (
            <article key={item.id} className="p-4 space-y-2.5">
              <div className="space-y-0.5">
                <Link
                  to={detailPath}
                  state={linkState}
                  className="text-sm font-semibold text-ink hover:text-brand transition-colors duration-150"
                >
                  {item.category === 'lupa-absen' &&
                  Array.isArray(item.details.entries)
                    ? (() => {
                        const named = item.details.entries
                          .map((row) => row.employeeName.trim())
                          .filter(Boolean);
                        if (named.length === 1) {
                          return formatContractPersonName(named[0]);
                        }
                        if (named.length > 1) {
                          return `${formatContractPersonName(named[0])} (+${named.length - 1} karyawan)`;
                        }
                        const dept = item.details.departmentLabel?.trim();
                        return dept
                          ? `Dept. ${dept} (Siap Cetak)`
                          : 'Formulir Kosong — Lupa Absen';
                      })()
                    : item.employee.fullName.trim()
                      ? formatContractPersonName(item.employee.fullName)
                      : item.category === 'internal-memo' ||
                          item.category === 'surat-pemberitahuan'
                        ? item.details.recipientName?.trim() || 'Seluruh Karyawan'
                        : item.category === 'dispensasi-karyawan'
                          ? 'Formulir Manual — Dispensasi'
                          : item.category === 'lupa-absen'
                            ? 'Formulir Kosong — Lupa Absen'
                            : 'Formulir Kosong — Rekap HRD'}
                </Link>
                <p className="text-xs text-ink-muted tabular-nums">
                  {item.documentNumber} · {formatLeaveStatusLabel(item.status)}
                </p>
                {showCategory ? (
                  <p className="text-xs text-ink-muted tabular-nums">
                    Diperbarui {formatIsoTimestampId(item.updatedAt, timeZone)}
                  </p>
                ) : null}
              </div>

              <p className="text-sm text-ink-secondary">
                {categoryLabel
                  ? typeLabel !== categoryLabel
                    ? `${categoryLabel} · ${typeLabel}`
                    : categoryLabel
                  : typeLabel}
              </p>
              <p className="text-xs text-ink-muted tabular-nums [overflow-wrap:anywhere]">
                {meta.primary} · {meta.secondary}
              </p>

              <div className="pt-1 flex items-center gap-2 flex-wrap">
                <LinkButton to={detailPath} state={linkState} variant="secondary" size="sm">
                  Lihat &amp; Cetak
                </LinkButton>
                {isDraft ? (
                  <>
                    <LinkButton to={editPath} state={linkState} variant="tertiary" size="sm">
                      Ubah
                    </LinkButton>
                    <Button
                      variant="tertiary"
                      size="sm"
                      aria-label={`Hapus draf ${item.documentNumber}`}
                      onClick={() => onRequestDelete(item)}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      Hapus
                    </Button>
                  </>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
