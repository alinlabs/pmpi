import type { EmployeeRecord } from '../../data/schemas/employee-schema';
import type { JobRole } from '../../data/schemas/job-role-schema';
import type { LetterNumberRegisterEntry } from '../../data/schemas/letter-number-register-schema';
import {
  createSubmissionInputSchema,
  type CreateSubmissionInput,
  type SubmissionRequest,
  type SubmissionStatus,
} from '../../data/schemas/submission-request-schema';
import type {
  SubmissionCategory,
  SubmissionCategoryCatalogItem,
} from '../../data/schemas/submission-type-schema';
import { calculateTimeDurationMinutes } from '../../lib/time-range';
import {
  buildCandidateDocumentPayload,
  buildUnsavedPreviewSubmissionRequest,
  type DocumentFieldErrors,
  type DocumentFormValues,
} from '../../pages/dokumen/document-form-helpers';
import { calculateWorkingDays } from '../leave-requests/leave-day-calculator';
import {
  resolveEmployeeDirectSupervisorDetails,
  toSubmissionEmployee,
} from './document-employee-resolver';
import {
  buildHrgaEmployeeSnapshot,
  calculatePbCompensation,
  formatKtpStreetWithRtRw,
} from './hrga-legal-helpers';
import {
  computeAutoLetterNumberParts,
  formatOfficialLetterNumber,
  supportsSegmentedLetterNumber,
  type OfficialLetterNumberParts,
} from './hrga-letter-number';
import type { LetterNumberFormatSettings } from './letter-number-format-settings';
import { syncPkwtOnEmployeePrefill } from './pkwt-duration';

export type DocumentCreationMode = 'single' | 'bulk';

export interface BulkCandidateEntry {
  id: string;
  fullName: string;
  position: string;
  department: string;
  employeeNumber: string;
}

export type BulkCandidateRowErrors = Partial<
  Record<'fullName' | 'position' | 'department' | 'employeeNumber', string>
>;

export interface BuiltBulkDocumentItem {
  index: number;
  label: string;
  employeeRecord: EmployeeRecord | null;
  values: DocumentFormValues;
  payload: CreateSubmissionInput & { status: SubmissionStatus };
  previewRequest: SubmissionRequest;
}

export type BuildBulkPayloadsResult =
  | {
      ok: true;
      items: BuiltBulkDocumentItem[];
    }
  | {
      ok: false;
      fieldErrors: DocumentFieldErrors;
      candidateErrors: Record<string, BulkCandidateRowErrors>;
      bulkError: string | null;
    };

export function supportsBulkEmployeeSelection(category: SubmissionCategory): boolean {
  return category !== 'checklist-interview';
}

export function createEmptyBulkCandidateEntry(id: string): BulkCandidateEntry {
  return {
    id,
    fullName: '',
    position: '',
    department: '',
    employeeNumber: '',
  };
}

export function buildBulkEmployeeFormValues(params: {
  categoryCatalog: SubmissionCategoryCatalogItem;
  baseValues: DocumentFormValues;
  employee: EmployeeRecord;
  todayIso: string;
  preserveCustomCompensation?: boolean;
  allEmployees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
}): DocumentFormValues {
  const {
    categoryCatalog,
    baseValues,
    employee,
    todayIso,
    preserveCustomCompensation = false,
    allEmployees = [],
    jobRoles = [],
  } = params;
  const category = categoryCatalog.category;
  const resolved = toSubmissionEmployee(employee);
  const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
    employee,
    employees: allEmployees.length > 0 ? allEmployees : [employee],
    jobRoles,
  });
  const isHrga = categoryCatalog.group === 'hrga';
  const snapshot = isHrga ? buildHrgaEmployeeSnapshot(employee) : baseValues.pkwtEmployeeSnapshot;

  const offeringAddress = employee.ktpAddress
    ? [
        [
          formatKtpStreetWithRtRw(employee.ktpAddress),
          employee.ktpAddress.village ? `Desa ${employee.ktpAddress.village}` : '',
          employee.ktpAddress.district ? `Kec. ${employee.ktpAddress.district}` : '',
        ]
          .filter(Boolean)
          .join(', '),
        employee.ktpAddress.city?.trim() || '',
      ]
        .filter(Boolean)
        .join('\n')
    : '';

  const syncedPkwt =
    category === 'surat-pkwt'
      ? syncPkwtOnEmployeePrefill(
          {
            startDate: baseValues.startDate,
            durationMonths: baseValues.pkwtDurationMonths,
            endDate: baseValues.endDate,
          },
          employee.employmentStartDate,
          employee.employmentEndDate,
        )
      : null;

  const pbStart =
    category === 'pb-kompensasi'
      ? employee.employmentStartDate || employee.joinDate || baseValues.joinDate
      : baseValues.joinDate;
  const pbEnd =
    category === 'pb-kompensasi'
      ? employee.employmentEndDate || baseValues.effectiveDate
      : baseValues.effectiveDate;
  const pbCalc =
    category === 'pb-kompensasi' ? calculatePbCompensation(pbStart, pbEnd) : null;

  const mutasiStatus =
    employee.employmentStatus === 'tetap'
      ? 'Karyawan Tetap'
      : employee.employmentStatus === 'kontrak'
        ? 'Karyawan Kontrak (PKWT)'
        : baseValues.currentStatus;

  return {
    ...baseValues,
    fullName: resolved.fullName,
    employeeNumber: resolved.employeeNumber ?? '',
    position: resolved.position,
    department: resolved.department,
    requestDate:
      category === 'pakta-integritas'
        ? baseValues.effectiveDate || baseValues.requestDate || todayIso
        : baseValues.requestDate || todayIso,
    pkwtEmployeeSnapshot: snapshot,
    ...(syncedPkwt
      ? {
          requestDate: syncedPkwt.startDate || baseValues.requestDate || todayIso,
          startDate: syncedPkwt.startDate,
          pkwtDurationMonths: syncedPkwt.durationMonths,
          endDate: syncedPkwt.endDate,
        }
      : {}),
    ...(category === 'surat-offering'
      ? {
          targetJoinDate: employee.employmentStartDate || baseValues.targetJoinDate,
          recipientAddress: offeringAddress || baseValues.recipientAddress,
          directSupervisor: supervisorDetails.supervisorPosition,
        }
      : {}),
    ...(category === 'surat-teguran'
      ? {
          directSupervisor: supervisorDetails.supervisorPosition,
        }
      : {}),
    ...(category === 'surat-peringatan-hrga'
      ? {
          recipientNameOverride: resolved.fullName.toUpperCase(),
          recipientNik: employee.employeeCode.trim() || resolved.employeeNumber || '',
          recipientSection: resolved.department.toUpperCase(),
          ...(supervisorDetails.supervisorName
            ? {
                issuerName: supervisorDetails.supervisorName,
                issuerTitle: supervisorDetails.supervisorPosition,
              }
            : {}),
        }
      : {}),
    ...(category === 'permohonan-cuti' ||
    category === 'izin-masuk-terlambat' ||
    category === 'izin-keluar' ||
    category === 'izin-sakit' ||
    category === 'izin-tidak-masuk-kerja' ||
    category === 'lupa-absen' ||
    category === 'dispensasi-karyawan'
      ? {
          supervisorName:
            category === 'permohonan-cuti' ||
            category === 'izin-masuk-terlambat' ||
            category === 'izin-keluar' ||
            category === 'izin-tidak-masuk-kerja'
              ? supervisorDetails.supervisorName
              : baseValues.supervisorName,
          sigApproverTitle:
            baseValues.sigApproverTitle.trim() || supervisorDetails.supervisorPosition,
        }
      : {}),
    ...(category === 'surat-peringatan'
      ? {
          requesterName: supervisorDetails.supervisorName,
        }
      : {}),
    ...(category === 'pb-kompensasi'
      ? {
          joinDate: pbStart,
          effectiveDate: pbEnd,
          pkwtNumber: employee.referenceNumber?.trim() || baseValues.pkwtNumber,
          pkwtDate: employee.employmentStartDate || baseValues.pkwtDate,
          compensationAmount:
            !preserveCustomCompensation && pbCalc?.valid
              ? pbCalc.formattedInput
              : baseValues.compensationAmount || (pbCalc?.valid ? pbCalc.formattedInput : ''),
        }
      : {}),
    ...(category === 'surat-phk'
      ? {
          joinDate: employee.joinDate || employee.employmentStartDate || baseValues.joinDate,
          effectiveDate: employee.employmentEndDate || baseValues.effectiveDate,
          pkwtNumber: employee.referenceNumber?.trim() || baseValues.pkwtNumber,
          pkwtDate: employee.employmentStartDate || baseValues.pkwtDate,
        }
      : {}),
    ...(category === 'pb-pengakhiran' || category === 'risalah-bipartite'
      ? {
          joinDate: employee.joinDate || employee.employmentStartDate || baseValues.joinDate,
          effectiveDate: employee.employmentEndDate || baseValues.effectiveDate,
        }
      : {}),
    ...(category === 'surat-pengunduran-diri'
      ? {
          effectiveDate: employee.employmentEndDate || baseValues.effectiveDate,
        }
      : {}),
    ...(category === 'sk-kerja' || category === 'surat-referensi'
      ? {
          joinDate: employee.joinDate || employee.employmentStartDate || baseValues.joinDate,
          endDate: employee.employmentEndDate || baseValues.endDate,
        }
      : {}),
    ...(category === 'perjanjian-kerahasiaan'
      ? {
          effectiveDate:
            employee.employmentStartDate ||
            employee.joinDate ||
            baseValues.effectiveDate ||
            todayIso,
        }
      : {}),
    ...(category === 'form-checklist'
      ? {
          joinDate: employee.joinDate || employee.employmentStartDate || baseValues.joinDate,
          requestDate: baseValues.requestDate || todayIso,
        }
      : {}),
    ...(category === 'mutasi-demosi'
      ? {
          currentGrade: employee.grade?.trim() || baseValues.currentGrade,
          currentStatus: mutasiStatus,
        }
      : {}),
  };
}

export function buildBulkSequentialValues(params: {
  category: SubmissionCategory;
  itemValues: DocumentFormValues;
  baseValues: DocumentFormValues;
  baseAutoParts?: OfficialLetterNumberParts;
  itemAutoParts?: OfficialLetterNumberParts;
  index: number;
}): {
  values: DocumentFormValues;
  autoParts?: OfficialLetterNumberParts;
} {
  const { category, itemValues, baseValues, baseAutoParts, itemAutoParts, index } = params;
  if (!supportsSegmentedLetterNumber(category)) {
    return {
      values: itemValues,
      autoParts: itemAutoParts ?? baseAutoParts,
    };
  }

  const effectiveAutoParts = itemAutoParts ?? baseAutoParts;
  const rawBaseSeq = baseValues.letterNoSeq.trim();
  const autoSeqRaw = baseAutoParts?.seq?.trim() || effectiveAutoParts?.seq?.trim() || '001';

  let computedSeq: string;
  if (rawBaseSeq) {
    if (/^\d+$/.test(rawBaseSeq)) {
      const startNum = Number.parseInt(rawBaseSeq, 10);
      const padLen = Math.max(effectiveAutoParts?.seq.length ?? 3, rawBaseSeq.length, 3);
      computedSeq = String(startNum + index).padStart(padLen, '0');
    } else {
      computedSeq = index === 0 ? rawBaseSeq : `${rawBaseSeq}-${index + 1}`;
    }
  } else {
    const startNum = /^\d+$/.test(autoSeqRaw) ? Number.parseInt(autoSeqRaw, 10) : 1;
    const padLen = Math.max(effectiveAutoParts?.seq.length ?? 3, 3);
    computedSeq = String(startNum + index).padStart(padLen, '0');
  }

  const nextAutoParts = effectiveAutoParts
    ? {
        ...effectiveAutoParts,
        seq: computedSeq,
      }
    : undefined;

  return {
    values: {
      ...itemValues,
      letterNoSeq: computedSeq,
    },
    autoParts: nextAutoParts,
  };
}

export function formatBulkStartingLetterPreview(params: {
  category: SubmissionCategory;
  baseValues: DocumentFormValues;
  autoLetterParts?: OfficialLetterNumberParts;
  count: number;
}): { first: string; last: string } | null {
  const { category, baseValues, autoLetterParts, count } = params;
  if (!supportsSegmentedLetterNumber(category) || count <= 0) {
    return null;
  }

  const firstSeqResult = buildBulkSequentialValues({
    category,
    itemValues: baseValues,
    baseValues,
    baseAutoParts: autoLetterParts,
    itemAutoParts: autoLetterParts,
    index: 0,
  });
  const lastSeqResult = buildBulkSequentialValues({
    category,
    itemValues: baseValues,
    baseValues,
    baseAutoParts: autoLetterParts,
    itemAutoParts: autoLetterParts,
    index: count - 1,
  });

  if (!firstSeqResult.autoParts || !lastSeqResult.autoParts) {
    return null;
  }

  const resolvePreview = (vals: DocumentFormValues, parts: OfficialLetterNumberParts) =>
    formatOfficialLetterNumber({
      seq: vals.letterNoSeq.trim() || parts.seq,
      code: vals.letterNoCode.trim() || parts.code,
      day: vals.letterNoDay.trim() || parts.day,
      includeDate:
        vals.letterNoIncludeDate !== null ? vals.letterNoIncludeDate : parts.includeDate,
      dateFormat: vals.letterNoDateFormat || parts.dateFormat,
      separator: vals.letterNoSeparator || parts.separator,
      seqSeparator: vals.letterNoSeqSeparator || (vals.letterNoSeparator ? undefined : parts.seqSeparator),
      codeSeparator: vals.letterNoCodeSeparator || (vals.letterNoSeparator ? undefined : parts.codeSeparator),
      dateSeparator: vals.letterNoDateSeparator || (vals.letterNoSeparator ? undefined : parts.dateSeparator),
      monthSeparator: vals.letterNoMonthSeparator || (vals.letterNoSeparator ? undefined : parts.monthSeparator),
      month: vals.letterNoMonth.trim() || parts.month,
      year: vals.letterNoYear.trim() || parts.year,
    });

  return {
    first: resolvePreview(firstSeqResult.values, firstSeqResult.autoParts),
    last: resolvePreview(lastSeqResult.values, lastSeqResult.autoParts),
  };
}

export function buildBulkCandidatePayloads(params: {
  categoryCatalog: SubmissionCategoryCatalogItem;
  baseValues: DocumentFormValues;
  employees: readonly EmployeeRecord[];
  allEmployees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  candidateEntries?: readonly BulkCandidateEntry[];
  targetStatus: SubmissionStatus;
  workWeek: readonly number[];
  holidays: readonly string[];
  todayIso: string;
  existingDocuments?: readonly SubmissionRequest[];
  registerEntries?: readonly LetterNumberRegisterEntry[];
  preserveCustomCompensation?: boolean;
  formatSettings?: LetterNumberFormatSettings;
}): BuildBulkPayloadsResult {
  const {
    categoryCatalog,
    baseValues,
    employees,
    allEmployees,
    jobRoles = [],
    candidateEntries = [],
    targetStatus,
    workWeek,
    holidays,
    todayIso,
    existingDocuments = [],
    registerEntries = [],
    preserveCustomCompensation = false,
    formatSettings,
  } = params;
  const supervisorLookupEmployees =
    allEmployees && allEmployees.length > 0 ? allEmployees : employees;

  const category = categoryCatalog.category;
  const supportsSegmented = supportsSegmentedLetterNumber(category);
  const baseEffectiveDate =
    category === 'surat-pkwt'
      ? baseValues.startDate
      : category === 'pakta-integritas'
        ? baseValues.effectiveDate
        : baseValues.requestDate;

  const baseAutoParts = supportsSegmented
    ? computeAutoLetterNumberParts({
        category,
        dateIso: baseEffectiveDate,
        fallbackDateIso: todayIso,
        existingDocuments,
        registerEntries,
        formatSettings,
      })
    : undefined;

  if (supportsBulkEmployeeSelection(category)) {
    if (employees.length === 0) {
      return {
        ok: false,
        fieldErrors: {
          fullName: 'Pilih minimal 1 karyawan untuk pembuatan dokumen bulk.',
        },
        candidateErrors: {},
        bulkError: 'Pilih minimal 1 karyawan terlebih dahulu.',
      };
    }

    const builtItems: BuiltBulkDocumentItem[] = [];
    const fieldErrors: DocumentFieldErrors = {};
    const failedEmployeeLabels: string[] = [];
    let firstIssueDetail = '';

    for (let idx = 0; idx < employees.length; idx++) {
      const emp = employees[idx];
      const itemValuesBase = buildBulkEmployeeFormValues({
        categoryCatalog,
        baseValues,
        employee: emp,
        todayIso,
        preserveCustomCompensation,
        allEmployees: supervisorLookupEmployees,
        jobRoles,
      });

      const itemEffectiveDate =
        category === 'surat-pkwt'
          ? itemValuesBase.startDate
          : category === 'pakta-integritas'
            ? itemValuesBase.effectiveDate
            : itemValuesBase.requestDate;

      const itemAutoParts = supportsSegmented
        ? computeAutoLetterNumberParts({
            category,
            dateIso: itemEffectiveDate,
            fallbackDateIso: todayIso,
            existingDocuments,
            registerEntries,
            formatSettings,
          })
        : undefined;

      const { values: seqValues, autoParts: resolvedAutoParts } =
        buildBulkSequentialValues({
          category,
          itemValues: itemValuesBase,
          baseValues,
          baseAutoParts,
          itemAutoParts,
          index: idx,
        });

      const workingDayCalc = calculateWorkingDays({
        startDate: seqValues.startDate,
        endDate: seqValues.endDate,
        workWeek,
        holidays,
      });
      const workingDays = workingDayCalc.valid ? workingDayCalc.workingDays : 0;

      const timeCalc =
        category === 'izin-keluar' && seqValues.endTime.trim()
          ? calculateTimeDurationMinutes(seqValues.startTime, seqValues.endTime)
          : null;
      const durationMinutes = timeCalc?.valid ? timeCalc.minutes : undefined;

      const preserveHrOnlyEmployee = category === 'izin-sakit';
      const candidate = buildCandidateDocumentPayload(
        category,
        seqValues,
        targetStatus,
        workingDays,
        durationMinutes,
        resolvedAutoParts,
        { preserveHrOnlyEmployee },
      );

      const parsed = createSubmissionInputSchema.safeParse(candidate);
      if (!parsed.success) {
        failedEmployeeLabels.push(emp.fullName);
        if (!firstIssueDetail && parsed.error.issues[0]?.message) {
          firstIssueDetail = `${emp.fullName}: ${parsed.error.issues[0].message}`;
        }
        for (const issue of parsed.error.issues) {
          const leafKey = issue.path[issue.path.length - 1];
          if (typeof leafKey !== 'string') continue;

          if (category === 'surat-pkwt' && leafKey === 'requestDate') {
            if (!fieldErrors.startDate) {
              fieldErrors.startDate =
                'Tanggal mulai kontrak harus diisi atau dilengkapi pada data karyawan.';
            }
            continue;
          }
          if (category === 'pakta-integritas' && leafKey === 'requestDate') {
            if (!fieldErrors.effectiveDate) {
              fieldErrors.effectiveDate =
                'Tanggal tanda tangan harus berupa tanggal yang valid (YYYY-MM-DD).';
            }
            continue;
          }
          if (
            leafKey === 'fullName' ||
            leafKey === 'employeeNumber' ||
            leafKey === 'position' ||
            leafKey === 'department'
          ) {
            if (!fieldErrors.fullName) {
              fieldErrors.fullName = `${emp.fullName}: ${issue.message}`;
            }
            continue;
          }
          if (!(leafKey in fieldErrors)) {
            fieldErrors[leafKey as keyof DocumentFormValues] = issue.message;
          }
        }
        continue;
      }

      const typeExists = categoryCatalog.subtypes.some(
        (item) => item.code === parsed.data.details.typeCode,
      );
      if (!typeExists) {
        return {
          ok: false,
          fieldErrors: { typeCode: 'Jenis dokumen yang dipilih tidak tersedia.' },
          candidateErrors: {},
          bulkError: 'Jenis dokumen yang dipilih tidak tersedia.',
        };
      }

      const previewRequest = buildUnsavedPreviewSubmissionRequest({
        categoryCatalog,
        values: seqValues,
        workingDays,
        durationMinutes,
        autoLetterParts: resolvedAutoParts,
        preserveHrOnlyEmployee,
      });

      builtItems.push({
        index: idx,
        label: previewRequest.employee.fullName || emp.fullName,
        employeeRecord: emp,
        values: seqValues,
        payload: { ...parsed.data, status: targetStatus },
        previewRequest,
      });
    }

    if (failedEmployeeLabels.length > 0) {
      const previewNames = failedEmployeeLabels.slice(0, 3).join(', ');
      const suffix =
        failedEmployeeLabels.length > 3
          ? ` dan ${failedEmployeeLabels.length - 3} lainnya`
          : '';
      return {
        ok: false,
        fieldErrors,
        candidateErrors: {},
        bulkError:
          firstIssueDetail ||
          `Lengkapi data wajib untuk ${previewNames}${suffix} atau isi nilai bawaan pada rincian dokumen.`,
      };
    }

    return { ok: true, items: builtItems };
  }

  // checklist-interview: multi-candidate rows
  if (candidateEntries.length === 0) {
    return {
      ok: false,
      fieldErrors: { fullName: 'Tambahkan minimal 1 kandidat.' },
      candidateErrors: {},
      bulkError: 'Tambahkan minimal 1 kandidat untuk pembuatan bulk.',
    };
  }

  const builtItems: BuiltBulkDocumentItem[] = [];
  const fieldErrors: DocumentFieldErrors = {};
  const candidateErrors: Record<string, BulkCandidateRowErrors> = {};
  let hasAnyError = false;

  for (let idx = 0; idx < candidateEntries.length; idx++) {
    const entry = candidateEntries[idx];
    const rowErr: BulkCandidateRowErrors = {};
    if (!entry.fullName.trim()) {
      rowErr.fullName = 'Nama kandidat wajib diisi.';
    }
    if (!entry.position.trim()) {
      rowErr.position = 'Posisi yang dilamar wajib diisi.';
    }
    if (!entry.department.trim()) {
      rowErr.department = 'Departemen / divisi tujuan wajib diisi.';
    }
    if (Object.keys(rowErr).length > 0) {
      candidateErrors[entry.id] = rowErr;
      hasAnyError = true;
    }

    const candidateValues: DocumentFormValues = {
      ...baseValues,
      fullName: entry.fullName,
      position: entry.position,
      department: entry.department,
      employeeNumber: entry.employeeNumber,
      requestDate: baseValues.requestDate || todayIso,
    };

    const candidate = buildCandidateDocumentPayload(
      category,
      candidateValues,
      targetStatus,
      0,
      undefined,
      undefined,
    );
    const parsed = createSubmissionInputSchema.safeParse(candidate);
    if (!parsed.success) {
      hasAnyError = true;
      for (const issue of parsed.error.issues) {
        const leafKey = issue.path[issue.path.length - 1];
        if (typeof leafKey !== 'string') continue;
        if (
          leafKey === 'fullName' ||
          leafKey === 'position' ||
          leafKey === 'department' ||
          leafKey === 'employeeNumber'
        ) {
          continue;
        }
        if (!(leafKey in fieldErrors)) {
          fieldErrors[leafKey as keyof DocumentFormValues] = issue.message;
        }
      }
      continue;
    }

    const typeExists = categoryCatalog.subtypes.some(
      (item) => item.code === parsed.data.details.typeCode,
    );
    if (!typeExists) {
      return {
        ok: false,
        fieldErrors: { typeCode: 'Jenis dokumen yang dipilih tidak tersedia.' },
        candidateErrors: {},
        bulkError: 'Jenis dokumen yang dipilih tidak tersedia.',
      };
    }

    if (Object.keys(rowErr).length === 0) {
      const previewRequest = buildUnsavedPreviewSubmissionRequest({
        categoryCatalog,
        values: candidateValues,
        workingDays: 0,
      });

      builtItems.push({
        index: idx,
        label: previewRequest.employee.fullName,
        employeeRecord: null,
        values: candidateValues,
        payload: { ...parsed.data, status: targetStatus },
        previewRequest,
      });
    }
  }

  if (hasAnyError) {
    return {
      ok: false,
      fieldErrors,
      candidateErrors,
      bulkError: 'Periksa kembali data kandidat dan rincian interview sebelum menyimpan.',
    };
  }

  return { ok: true, items: builtItems };
}

export function buildBulkPreviewRequests(params: {
  categoryCatalog: SubmissionCategoryCatalogItem;
  baseValues: DocumentFormValues;
  employees: readonly EmployeeRecord[];
  allEmployees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  candidateEntries?: readonly BulkCandidateEntry[];
  workWeek: readonly number[];
  holidays: readonly string[];
  todayIso: string;
  existingDocuments?: readonly SubmissionRequest[];
  registerEntries?: readonly LetterNumberRegisterEntry[];
  preserveCustomCompensation?: boolean;
  formatSettings?: LetterNumberFormatSettings;
}): SubmissionRequest[] {
  const {
    categoryCatalog,
    baseValues,
    employees,
    allEmployees,
    jobRoles = [],
    candidateEntries = [],
    workWeek,
    holidays,
    todayIso,
    existingDocuments = [],
    registerEntries = [],
    preserveCustomCompensation = false,
    formatSettings,
  } = params;
  const supervisorLookupEmployees =
    allEmployees && allEmployees.length > 0 ? allEmployees : employees;

  const category = categoryCatalog.category;
  const supportsSegmented = supportsSegmentedLetterNumber(category);
  const baseEffectiveDate =
    category === 'surat-pkwt'
      ? baseValues.startDate
      : category === 'pakta-integritas'
        ? baseValues.effectiveDate
        : baseValues.requestDate;

  const baseAutoParts = supportsSegmented
    ? computeAutoLetterNumberParts({
        category,
        dateIso: baseEffectiveDate,
        fallbackDateIso: todayIso,
        existingDocuments,
        registerEntries,
        formatSettings,
      })
    : undefined;

  if (supportsBulkEmployeeSelection(category)) {
    return employees.map((emp, idx) => {
      const itemValuesBase = buildBulkEmployeeFormValues({
        categoryCatalog,
        baseValues,
        employee: emp,
        todayIso,
        preserveCustomCompensation,
        allEmployees: supervisorLookupEmployees,
        jobRoles,
      });

      const itemEffectiveDate =
        category === 'surat-pkwt'
          ? itemValuesBase.startDate
          : category === 'pakta-integritas'
            ? itemValuesBase.effectiveDate
            : itemValuesBase.requestDate;

      const itemAutoParts = supportsSegmented
        ? computeAutoLetterNumberParts({
            category,
            dateIso: itemEffectiveDate,
            fallbackDateIso: todayIso,
            existingDocuments,
            registerEntries,
            formatSettings,
          })
        : undefined;

      const { values: seqValues, autoParts: resolvedAutoParts } =
        buildBulkSequentialValues({
          category,
          itemValues: itemValuesBase,
          baseValues,
          baseAutoParts,
          itemAutoParts,
          index: idx,
        });

      const workingDayCalc = calculateWorkingDays({
        startDate: seqValues.startDate,
        endDate: seqValues.endDate,
        workWeek,
        holidays,
      });
      const workingDays = workingDayCalc.valid ? workingDayCalc.workingDays : 0;

      const timeCalc =
        category === 'izin-keluar' && seqValues.endTime.trim()
          ? calculateTimeDurationMinutes(seqValues.startTime, seqValues.endTime)
          : null;
      const durationMinutes = timeCalc?.valid ? timeCalc.minutes : undefined;

      return buildUnsavedPreviewSubmissionRequest({
        categoryCatalog,
        values: seqValues,
        workingDays,
        durationMinutes,
        autoLetterParts: resolvedAutoParts,
        preserveHrOnlyEmployee: true,
      });
    });
  }

  return candidateEntries.map((entry) => {
    const candidateValues: DocumentFormValues = {
      ...baseValues,
      fullName: entry.fullName,
      position: entry.position,
      department: entry.department,
      employeeNumber: entry.employeeNumber,
      requestDate: baseValues.requestDate || todayIso,
    };

    return buildUnsavedPreviewSubmissionRequest({
      categoryCatalog,
      values: candidateValues,
      workingDays: 0,
    });
  });
}
