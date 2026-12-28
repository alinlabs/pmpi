import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { SubmissionRequest } from '../../data/schemas/submission-request-schema';
import { formatWorkingDaysLabel } from '../../lib/formatters';
import { formatDurationMinutesId } from '../../lib/time-range';
import {
  formatIndonesianWeekdayRange,
  formatLeaveExecutionDateText,
  formatLeaveExecutionWeekdayText,
  formatPersonNameOrDots,
  formatUmumDateOrDots,
  getIndonesianWeekdayLabel,
  resolveEffectiveLeaveDates,
} from './umum-form-helpers';
import { formatLeaveAbsenceCodeLabel } from '../leave-requests/leave-policy-catalog';

export type DispensasiSubmissionRequest = Extract<
  SubmissionRequest,
  { category: 'lupa-absen' | 'dispensasi-karyawan' }
>;

export type EmployeePermissionSubmissionRequest = Extract<
  SubmissionRequest,
  {
    category:
      | 'permohonan-cuti'
      | 'izin-masuk-terlambat'
      | 'izin-keluar'
      | 'izin-sakit'
      | 'izin-tidak-masuk-kerja'
      | 'lupa-absen'
      | 'dispensasi-karyawan';
  }
>;

export interface DispensasiIdentityRow {
  label: string;
  value: string;
  bold?: boolean;
}

export interface DispensasiExtraDetail {
  label: string;
  value: string;
}

export interface DispensasiProseModel {
  introLine: string;
  identityRows: DispensasiIdentityRow[];
  applicationParagraph: string;
  reasonLabel: string;
  reasonValue: string;
  extraDetails: DispensasiExtraDetail[];
  closingParagraph: string;
  tembusanText: string;
}

function isLikelyIndonesianNik(value: string): boolean {
  return /^\d{16}$/.test(value.trim());
}

/**
 * Resolves ID Karyawan strictly without leaking 16-digit KTP NIK.
 */
export function resolveDispensasiEmployeeId(
  employeeNumber?: string | null,
  employeeRecord?: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'> | null,
): string {
  const fromRecord = employeeRecord?.employeeCode?.trim() ?? '';
  if (fromRecord) return fromRecord;

  const raw = employeeNumber?.trim() ?? '';
  if (!raw) return '................................';

  const firstSegment = raw.split('/')[0]?.trim() ?? '';
  const recordNik = employeeRecord?.nationalId?.trim() ?? '';

  if (
    !firstSegment ||
    (recordNik && firstSegment === recordNik) ||
    isLikelyIndonesianNik(firstSegment)
  ) {
    return '................................';
  }

  return firstSegment;
}

function buildIdentityRows(
  request: EmployeePermissionSubmissionRequest,
  employeeRecord?: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'> | null,
): DispensasiIdentityRow[] {
  return [
    {
      label: 'Nama Lengkap',
      value: formatPersonNameOrDots(request.employee.fullName),
      bold: Boolean(request.employee.fullName?.trim()),
    },
    {
      label: 'ID Karyawan',
      value: resolveDispensasiEmployeeId(request.employee.employeeNumber, employeeRecord),
    },
    {
      label: 'Departemen',
      value: request.employee.department?.trim() || '................................',
    },
    {
      label: 'Jabatan',
      value: request.employee.position?.trim() || '................................',
    },
  ];
}

function formatSingleOrRangeDatePhrase(
  startDate?: string | null,
  endDate?: string | null,
): { dayLabel: string; dateLabel: string } {
  const isSingleDay = !endDate || !startDate || startDate === endDate;
  const dayLabel = isSingleDay
    ? getIndonesianWeekdayLabel(startDate || endDate) || '....................'
    : formatIndonesianWeekdayRange(startDate, endDate);

  const dateLabel = isSingleDay
    ? formatUmumDateOrDots(startDate || endDate, '..............................')
    : `${formatUmumDateOrDots(startDate)} s/d ${formatUmumDateOrDots(endDate)}`;

  return { dayLabel, dateLabel };
}

function buildLupaAbsenDateAndReasonPhrase(
  request: Extract<DispensasiSubmissionRequest, { category: 'lupa-absen' }>,
): {
  subjectLabel: string;
  dayLabel: string;
  dateLabel: string;
  shortAutoReason: string;
} {
  const dateIso = request.details.date;
  const dayLabel = getIndonesianWeekdayLabel(dateIso) || '....................';
  const dateLabel = formatUmumDateOrDots(dateIso, '..............................');

  const inTime = request.details.actualInTime?.trim()
    ? `${request.details.actualInTime.trim()} WIB`
    : '';
  const outTime = request.details.actualOutTime?.trim()
    ? `${request.details.actualOutTime.trim()} WIB`
    : '';

  let subjectLabel = 'Tidak Melakukan Presensi Masuk dan Pulang';
  let shortAutoReason = '';

  if (request.details.typeCode === 'LUPA_ABSEN_MASUK') {
    subjectLabel = 'Tidak Melakukan Presensi Masuk';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else {
      shortAutoReason = 'pada jadwal masuk kerja yang bersangkutan';
    }
  } else if (request.details.typeCode === 'LUPA_ABSEN_PULANG') {
    subjectLabel = 'Tidak Melakukan Presensi Pulang';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk tercatat pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = 'pada jadwal pulang kerja yang bersangkutan';
    }
  } else {
    subjectLabel = 'Tidak Melakukan Presensi Masuk dan Pulang';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = 'pada jadwal kerja hari yang bersangkutan';
    }
  }

  return { subjectLabel, dayLabel, dateLabel, shortAutoReason };
}

function buildDispensasiKaryawanDateAndReasonPhrase(
  request: Extract<DispensasiSubmissionRequest, { category: 'dispensasi-karyawan' }>,
): {
  subjectLabel: string;
  dayLabel: string;
  dateLabel: string;
  shortAutoReason: string;
} {
  const dateIso = request.details.date;
  const dayLabel = getIndonesianWeekdayLabel(dateIso) || '....................';
  const dateLabel = formatUmumDateOrDots(dateIso, '..............................');

  const inTime = request.details.actualInTime?.trim()
    ? `${request.details.actualInTime.trim()} WIB`
    : '';
  const outTime = request.details.actualOutTime?.trim()
    ? `${request.details.actualOutTime.trim()} WIB`
    : '';

  let subjectLabel = 'Tidak Melakukan Presensi (Lupa Absensi)';
  let shortAutoReason = '';

  if (request.details.typeCode === 'DISPENSASI_TERLAMBAT_DATANG') {
    subjectLabel = 'Keterlambatan Masuk Kerja (Terlambat Datang)';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else {
      shortAutoReason = 'atas keterlambatan masuk kerja (kurang dari 1 hari)';
    }
  } else if (request.details.typeCode === 'DISPENSASI_PULANG_CEPAT') {
    subjectLabel = 'Kepulangan Lebih Awal (Pulang Lebih Cepat)';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk tercatat pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = 'untuk kepulangan kerja lebih awal (kurang dari 1 hari)';
    }
  } else if (request.details.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_MASUK') {
    subjectLabel = 'Tidak Bisa Melakukan Presensi Masuk';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else {
      shortAutoReason = '';
    }
  } else if (request.details.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN_PULANG') {
    subjectLabel = 'Tidak Bisa Melakukan Presensi Pulang';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang aktual pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = '';
    }
  } else if (request.details.typeCode === 'DISPENSASI_TIDAK_BISA_ABSEN') {
    subjectLabel = 'Kendala Pencatatan Kehadiran (Tidak Bisa Absensi)';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = '';
    }
  } else if (request.details.typeCode === 'DISPENSASI_LUPA_ABSEN_MASUK') {
    subjectLabel = 'Tidak Melakukan Presensi Masuk';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else {
      shortAutoReason = 'dengan jam pulang aktual tercatat pukul **......... WIB**';
    }
  } else if (request.details.typeCode === 'DISPENSASI_LUPA_ABSEN_PULANG') {
    subjectLabel = 'Tidak Melakukan Presensi Pulang';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang aktual pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = 'dengan jam masuk aktual tercatat pukul **......... WIB**';
    }
  } else {
    subjectLabel = 'Tidak Melakukan Presensi Masuk dan Pulang';
    if (inTime && outTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}** dan jam pulang aktual tercatat pukul **${outTime}**`;
    } else if (inTime) {
      shortAutoReason = `dengan jam masuk aktual tercatat pukul **${inTime}**`;
    } else if (outTime) {
      shortAutoReason = `dengan jam pulang aktual tercatat pukul **${outTime}**`;
    } else {
      shortAutoReason = '';
    }
  }

  return { subjectLabel, dayLabel, dateLabel, shortAutoReason };
}

export function buildDispensasiApplicationProse(params: {
  request: DispensasiSubmissionRequest;
  subtypeLabel?: string;
  employeeRecord?: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'> | null;
}): DispensasiProseModel {
  return buildEmployeePermissionProse(params);
}

export function buildEmployeePermissionProse(params: {
  request: EmployeePermissionSubmissionRequest;
  subtypeLabel?: string;
  employeeRecord?: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'> | null;
  izinSakitFlags?: { hasDoctorNote: boolean; isInpatient: boolean };
}): DispensasiProseModel {
  const { request, subtypeLabel, employeeRecord, izinSakitFlags } = params;

  const introLine = 'Saya yang bertanda tangan di bawah ini :';
  const identityRows = buildIdentityRows(request, employeeRecord);
  const reasonLabel = 'Hal Tersebut Terjadi Karena';
  const reasonValue =
    request.details.reason?.trim() ||
    '........................................................................';
  const tembusanText = '';

  if (request.category === 'lupa-absen' || request.category === 'dispensasi-karyawan') {
    let applicationParagraph = '';

    if (
      request.category === 'dispensasi-karyawan' &&
      request.details.typeCode === 'DISPENSASI_MANUAL'
    ) {
      const manualRaw = request.details.manualPresensiType?.trim() ?? '';
      const subjectLabel = manualRaw
        ? /^tidak melakukan presensi\b/i.test(manualRaw)
          ? manualRaw
          : `Tidak Melakukan Presensi ${manualRaw}`
        : 'Tidak Melakukan Presensi ............................';
      const dayLabel = getIndonesianWeekdayLabel(request.details.date) || '................';
      const dateLabel = formatUmumDateOrDots(
        request.details.date,
        '........................',
      );
      const inLabel = request.details.actualInTime?.trim()
        ? `${request.details.actualInTime.trim()} WIB`
        : '.......................... WIB';
      const outLabel = request.details.actualOutTime?.trim()
        ? `${request.details.actualOutTime.trim()} WIB`
        : '.......................... WIB';

      applicationParagraph =
        `Dengan ini ingin mengajukan permohonan dispensasi presensi atas **${subjectLabel}**, ` +
        `Pada Hari **${dayLabel}** Tanggal **${dateLabel}** dengan jam aktual tercatat Masuk Pukul **${inLabel}** & Pulang Pukul **${outLabel}**.`;
    } else {
      const datePhrase =
        request.category === 'lupa-absen'
          ? buildLupaAbsenDateAndReasonPhrase(request)
          : buildDispensasiKaryawanDateAndReasonPhrase(request);

      applicationParagraph =
        `Dengan ini ingin mengajukan permohonan dispensasi presensi atas **${datePhrase.subjectLabel}** pada ` +
        `Hari **${datePhrase.dayLabel}**, Tanggal **${datePhrase.dateLabel}**${datePhrase.shortAutoReason ? ` ${datePhrase.shortAutoReason}` : ''}.`;
    }

    const extraDetails: DispensasiExtraDetail[] = [];
    const witness = request.details.witnessName?.trim();
    if (witness) {
      extraDetails.push({
        label: 'Saksi yang Mengetahui',
        value: formatPersonNameOrDots(witness),
      });
    }
    if (request.category === 'dispensasi-karyawan' && request.details.attachmentNote?.trim()) {
      extraDetails.push({
        label: 'Dokumen Pendukung',
        value: request.details.attachmentNote.trim(),
      });
    }

    return {
      introLine,
      identityRows,
      applicationParagraph,
      reasonLabel,
      reasonValue,
      extraDetails,
      closingParagraph:
        'Dengan demikian saya mengajukan permohonan dispensasi presensi ini dengan sebenar-benarnya agar dapat diverifikasi dan diproses sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
      tembusanText,
    };
  }

  if (request.category === 'permohonan-cuti') {
    const jenisCuti =
      subtypeLabel?.trim() ||
      (request.details.typeCode === 'CUTI_TAHUNAN'
        ? 'Cuti Tahunan'
        : request.details.typeCode === 'CUTI_PENTING'
          ? 'Izin Dibayar Perusahaan'
          : 'Izin Tidak Dibayar Perusahaan');
    const effectiveLeaveDates = resolveEffectiveLeaveDates({
      startDate: request.details.startDate,
      endDate: request.details.endDate,
      leaveDates: request.details.leaveDates,
    });
    const dayLabel =
      effectiveLeaveDates.length > 0
        ? formatLeaveExecutionWeekdayText({
            startDate: request.details.startDate,
            endDate: request.details.endDate,
            leaveDates: effectiveLeaveDates,
          })
        : formatSingleOrRangeDatePhrase(
            request.details.startDate,
            request.details.endDate,
          ).dayLabel;
    const dateLabel =
      effectiveLeaveDates.length > 0
        ? formatLeaveExecutionDateText(
            request.details.startDate,
            request.details.endDate,
            {
              format: 'zero-padded',
              leaveDates: effectiveLeaveDates,
              compactSingleRange: true,
            },
          )
        : formatSingleOrRangeDatePhrase(
            request.details.startDate,
            request.details.endDate,
          ).dateLabel;

    const unit = request.details.dayUnit === 'k' ? 'k' : 'hk';
    const activeDayCount =
      unit === 'k'
        ? typeof request.details.calendarDays === 'number' &&
          Number.isFinite(request.details.calendarDays) &&
          request.details.calendarDays > 0
          ? request.details.calendarDays
          : effectiveLeaveDates.length > 0
            ? effectiveLeaveDates.length
            : request.details.workingDays
        : request.details.workingDays;
    const hasDays =
      typeof activeDayCount === 'number' &&
      Number.isFinite(activeDayCount) &&
      activeDayCount > 0;
    const durationPhrase = hasDays
      ? unit === 'k'
        ? `selama ${activeDayCount} hari kalender`
        : `selama ${formatWorkingDaysLabel(activeDayCount)}`
      : 'sesuai jadwal yang diajukan';

    const applicationParagraph =
      `Dengan ini ingin mengajukan permohonan **${jenisCuti}** yang dilaksanakan pada ` +
      `Hari **${dayLabel}**, Tanggal **${dateLabel}** ${durationPhrase} sesuai ketentuan perusahaan.`;

    const extraDetails: DispensasiExtraDetail[] = [];
    const hasJpayrollData = Boolean(
      request.details.leaveEntitlementYear?.trim() ||
        request.details.leaveQuotaDays?.trim() ||
        request.details.leaveTakenDays?.trim() ||
        request.details.leaveRemainingDays?.trim(),
    );
    if (hasJpayrollData) {
      const yearTxt = request.details.leaveEntitlementYear?.trim() || '......';
      const quotaTxt = request.details.leaveQuotaDays?.trim() || '....';
      const takenTxt = request.details.leaveTakenDays?.trim() || '....';
      const remTxt = request.details.leaveRemainingDays?.trim() || '....';
      extraDetails.push({
        label: 'Rekap Cuti (Jpayroll)',
        value: `Hak cuti tahun ${yearTxt} = ${quotaTxt} hk. | Diambil = ${takenTxt} hk. | Sisa = ${remTxt} hk.`,
      });
    }
    if (request.details.contactDuringAbsence?.trim()) {
      extraDetails.push({
        label: 'Kontak Selama Cuti',
        value: request.details.contactDuringAbsence.trim(),
      });
    }
    if (request.details.handoverTo?.trim()) {
      extraDetails.push({
        label: 'Pengalihan Tugas Kepada',
        value: formatPersonNameOrDots(request.details.handoverTo),
      });
    }
    if (request.details.handoverNotes?.trim()) {
      extraDetails.push({
        label: 'Catatan Serah Terima',
        value: request.details.handoverNotes.trim(),
      });
    }

    return {
      introLine,
      identityRows,
      applicationParagraph,
      reasonLabel,
      reasonValue,
      extraDetails,
      closingParagraph:
        'Dengan demikian saya mengajukan permohonan cuti/izin ini dengan sebenar-benarnya agar dapat dipertimbangkan dan disetujui sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
      tembusanText,
    };
  }

  if (request.category === 'izin-masuk-terlambat') {
    const jenisAlasan = subtypeLabel?.trim() || 'Izin Masuk Terlambat';
    const dayLabel = getIndonesianWeekdayLabel(request.details.date) || '....................';
    const dateLabel = formatUmumDateOrDots(request.details.date, '..............................');
    const arrivalPhrase = request.details.arrivalTime?.trim()
      ? `dengan perkiraan jam masuk pukul **${request.details.arrivalTime.trim()} WIB**`
      : 'pada jam kedatangan yang dilaporkan';

    const applicationParagraph =
      `Dengan ini ingin mengajukan permohonan **Izin Masuk Terlambat** (**${jenisAlasan}**) yang terjadi pada ` +
      `Hari **${dayLabel}**, Tanggal **${dateLabel}** ${arrivalPhrase}.`;

    const extraDetails: DispensasiExtraDetail[] = [];
    if (request.details.scheduledStartTime?.trim()) {
      extraDetails.push({
        label: 'Jadwal Masuk',
        value: `${request.details.scheduledStartTime.trim()} WIB`,
      });
    }
    if (request.details.absenceCode?.trim()) {
      extraDetails.push({
        label: 'Kode Jpayroll',
        value: formatLeaveAbsenceCodeLabel(request.details.absenceCode),
      });
    }
    if (request.details.workContinuationPlan?.trim()) {
      extraDetails.push({
        label: 'Penyesuaian Pekerjaan',
        value: request.details.workContinuationPlan.trim(),
      });
    }

    return {
      introLine,
      identityRows,
      applicationParagraph,
      reasonLabel,
      reasonValue,
      extraDetails,
      closingParagraph:
        'Dengan demikian saya mengajukan permohonan izin masuk terlambat ini dengan sebenar-benarnya agar dapat dimaklumi dan disetujui sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
      tembusanText,
    };
  }

  if (request.category === 'izin-keluar') {
    const jenisAlasan = subtypeLabel?.trim() || 'Izin Keluar';
    const dayLabel = getIndonesianWeekdayLabel(request.details.date) || '....................';
    const dateLabel = formatUmumDateOrDots(request.details.date, '..............................');
    const startTime = request.details.startTime?.trim()
      ? `${request.details.startTime.trim()} WIB`
      : '........ WIB';
    const endTime = request.details.endTime?.trim()
      ? `${request.details.endTime.trim()} WIB`
      : '........ WIB';
    const durationPhrase =
      request.details.durationMinutes && request.details.durationMinutes > 0
        ? ` (durasi sekitar ${formatDurationMinutesId(request.details.durationMinutes)})`
        : '';
    const destinationPhrase = request.details.destination?.trim()
      ? ` dengan tujuan ke **${request.details.destination.trim()}**`
      : '';

    const isPulangAwal = request.details.typeCode === 'PULANG_AWAL';
    const applicationParagraph =
      isPulangAwal && !request.details.endTime?.trim()
        ? `Dengan ini ingin mengajukan permohonan **Izin Keluar** (**${jenisAlasan}**) yang dilaksanakan pada ` +
          `Hari **${dayLabel}**, Tanggal **${dateLabel}**, pukul **${startTime}**${destinationPhrase}.`
        : `Dengan ini ingin mengajukan permohonan **Izin Keluar** (**${jenisAlasan}**) yang dilaksanakan pada ` +
          `Hari **${dayLabel}**, Tanggal **${dateLabel}**, mulai pukul **${startTime}** sampai dengan pukul **${endTime}**${durationPhrase}${destinationPhrase}.`;

    const extraDetails: DispensasiExtraDetail[] = [];
    if (request.details.scheduledEndTime?.trim()) {
      extraDetails.push({
        label: 'Jadwal Pulang',
        value: `${request.details.scheduledEndTime.trim()} WIB`,
      });
    }
    if (request.details.absenceCode?.trim()) {
      extraDetails.push({
        label: 'Kode Jpayroll',
        value: formatLeaveAbsenceCodeLabel(request.details.absenceCode),
      });
    }
    if (request.details.workContinuationPlan?.trim()) {
      extraDetails.push({
        label: 'Pengalihan Pekerjaan',
        value: request.details.workContinuationPlan.trim(),
      });
    }

    return {
      introLine,
      identityRows,
      applicationParagraph,
      reasonLabel,
      reasonValue,
      extraDetails,
      closingParagraph:
        'Dengan demikian saya mengajukan permohonan izin keluar ini dengan sebenar-benarnya agar dapat diketahui dan disetujui sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
      tembusanText,
    };
  }

  if (request.category === 'izin-sakit') {
    const jenisAlasan = subtypeLabel?.trim() || 'Izin Sakit';
    const { dayLabel, dateLabel } = formatSingleOrRangeDatePhrase(
      request.details.startDate,
      request.details.endDate,
    );
    const durationPhrase =
      request.details.workingDays > 0
        ? `selama ${formatWorkingDaysLabel(request.details.workingDays)}`
        : 'sesuai masa istirahat yang dibutuhkan';

    const applicationParagraph =
      `Dengan ini ingin mengajukan permohonan **Izin Sakit** (**${jenisAlasan}**) yang berlangsung pada ` +
      `Hari **${dayLabel}**, Tanggal **${dateLabel}** ${durationPhrase} dikarenakan kondisi kesehatan.`;

    const extraDetails: DispensasiExtraDetail[] = [];
    if (request.details.absenceCode?.trim()) {
      extraDetails.push({
        label: 'Kode Jpayroll',
        value: formatLeaveAbsenceCodeLabel(request.details.absenceCode),
      });
    }
    if (izinSakitFlags) {
      extraDetails.push({
        label: 'Surat dokter',
        value: izinSakitFlags.hasDoctorNote ? 'Ada' : 'Tidak ada',
      });
      extraDetails.push({
        label: 'Status opname',
        value: izinSakitFlags.isInpatient ? 'Ada (Rawat Inap)' : 'Tidak opname',
      });
    }
    if (request.details.attachmentNote?.trim()) {
      extraDetails.push({
        label: 'Dokumen Pendukung',
        value: request.details.attachmentNote.trim(),
      });
    }
    if (request.details.contactDuringAbsence?.trim()) {
      extraDetails.push({
        label: 'Kontak Selama Izin',
        value: request.details.contactDuringAbsence.trim(),
      });
    }
    if (request.details.handoverTo?.trim()) {
      extraDetails.push({
        label: 'Pengalihan Tugas Kepada',
        value: formatPersonNameOrDots(request.details.handoverTo),
      });
    }
    if (request.details.handoverNotes?.trim()) {
      extraDetails.push({
        label: 'Catatan Serah Terima',
        value: request.details.handoverNotes.trim(),
      });
    }

    return {
      introLine,
      identityRows,
      applicationParagraph,
      reasonLabel,
      reasonValue,
      extraDetails,
      closingParagraph:
        'Dengan demikian saya mengajukan permohonan izin sakit ini dengan sebenar-benarnya agar dapat dimaklumi dan diproses sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
      tembusanText,
    };
  }

  // izin-tidak-masuk-kerja
  const rawSubtype = subtypeLabel?.trim() || '';
  const customReason = request.details.customReasonLabel?.trim() || '';
  const kategoriDisplay =
    customReason ||
    (rawSubtype && !/isi sendiri/i.test(rawSubtype) ? rawSubtype : '');
  const absenceDate = request.details.date || request.requestDate;
  const dayLabel = getIndonesianWeekdayLabel(absenceDate) || '....................';
  const dateLabel = formatUmumDateOrDots(absenceDate, '..............................');

  const categoryPhrase = kategoriDisplay ? ` atas **${kategoriDisplay}**` : '';
  const applicationParagraph =
    `Dengan ini ingin mengajukan permohonan **Izin Tidak Masuk Kerja**${categoryPhrase} yang terjadi pada ` +
    `Hari **${dayLabel}**, Tanggal **${dateLabel}** selama **1 (satu) hari** kerja.`;

  const extraDetails: DispensasiExtraDetail[] = [];
  if (request.details.absenceCode?.trim()) {
    extraDetails.push({
      label: 'Kode Jpayroll',
      value: formatLeaveAbsenceCodeLabel(request.details.absenceCode),
    });
  }
  if (request.details.attachmentNote?.trim()) {
    extraDetails.push({
      label: 'Dokumen Pendukung',
      value: request.details.attachmentNote.trim(),
    });
  }
  if (request.details.contactDuringAbsence?.trim()) {
    extraDetails.push({
      label: 'Kontak Selama Izin',
      value: request.details.contactDuringAbsence.trim(),
    });
  }
  if (request.details.handoverTo?.trim()) {
    extraDetails.push({
      label: 'Pengalihan Tugas Kepada',
      value: formatPersonNameOrDots(request.details.handoverTo),
    });
  }
  if (request.details.handoverNotes?.trim()) {
    extraDetails.push({
      label: 'Catatan Serah Terima',
      value: request.details.handoverNotes.trim(),
    });
  }

  return {
    introLine,
    identityRows,
    applicationParagraph,
    reasonLabel,
    reasonValue,
    extraDetails,
    closingParagraph:
      'Dengan demikian saya mengajukan permohonan izin tidak masuk kerja ini dengan sebenar-benarnya agar dapat dipertimbangkan dan disetujui sebagaimana mestinya. Atas perhatian dan persetujuan Bapak/Ibu, saya ucapkan terima kasih.',
    tembusanText,
  };
}
