import { PDFDocument } from 'pdf-lib';
import type { DocumentFontFamily } from '../data/schemas/document-detail-schemas';
import {
  isEmployeeActive,
  type EmployeeRecord,
} from '../data/schemas/employee-schema';
import type { JobRole } from '../data/schemas/job-role-schema';
import type { LetterNumberRegisterEntry } from '../data/schemas/letter-number-register-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import type { SubmissionCategoryCatalogItem } from '../data/schemas/submission-type-schema';
import {
  buildBulkEmployeeFormValues,
  buildBulkSequentialValues,
} from '../features/documents/bulk-document-builder';
import {
  findMatchingEmployeeForDocument,
  resolveEmployeeDirectSupervisorDetails,
  sortEmployeesByName,
  toSubmissionEmployee,
} from '../features/documents/document-employee-resolver';
import {
  findMatchingEmployeeByCodeOrName,
  PMPI_OFFICIAL_ENTITY,
} from '../features/documents/hrga-legal-helpers';
import { resolveDispensasiApprover } from '../features/documents/document-signature-config';
import {
  computeAutoLetterNumberParts,
  supportsSegmentedLetterNumber,
} from '../features/documents/hrga-letter-number';
import { resolveIzinSakitApprovalMode } from '../features/documents/umum-form-helpers';
import { calculateWorkingDays } from '../features/leave-requests/leave-day-calculator';
import {
  buildInitialDocumentValues,
  buildUnsavedPreviewSubmissionRequest,
  type DocumentFormValues,
} from '../pages/dokumen/document-form-helpers';
import { getDocumentPrintSettingsSnapshot } from '../features/settings/document-print-settings';
import { withPdfFontFamily } from './fonts/register-cambria';
import { generatePdfDocument } from './generator';
import { withPdfChromeOptions } from './pdf-chrome-options';
import {
  buildFormChecklistBatchPdf,
  type FormChecklistBoxInput,
} from './hrga-pdf-builders';
import {
  buildBatchPdfFilename,
  buildSubmissionPdfFilename,
} from './pdf-filename';
import {
  buildIzinSakitHrOnlyBatchPdf,
  type IzinSakitBoxInput,
} from './umum-pdf-builders';

export interface BuildBatchEmployeesPdfParams {
  categoryCatalog: SubmissionCategoryCatalogItem;
  employees: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  templateValues?: DocumentFormValues | null;
  companyName: string;
  workWeek: readonly number[];
  holidays: readonly string[];
  workWeekSummary: string;
  todayIso: string;
  existingDocuments?: readonly SubmissionRequest[];
  registerEntries?: readonly LetterNumberRegisterEntry[];
}

export interface BuildBatchRequestsPdfParams {
  requests: readonly SubmissionRequest[];
  categoryCatalog: SubmissionCategoryCatalogItem;
  companyName: string;
  workWeekSummary: string;
  employees?: readonly EmployeeRecord[];
  jobRoles?: readonly JobRole[];
  filename?: string;
  title?: string;
  fontFamily?: DocumentFontFamily;
}

export interface GeneratedBatchEmployeesPdfResult {
  bytes: Uint8Array;
  blob: Blob;
  filename: string;
  mimeType: 'application/pdf';
  pageCount: number;
  employeeCount: number;
  title: string;
}

export function resolveBatchTargetEmployees(
  category: SubmissionCategoryCatalogItem['category'],
  employees: readonly EmployeeRecord[],
): EmployeeRecord[] {
  if (
    category === 'checklist-interview' ||
    category === 'checklist-daily' ||
    category === 'notulensi' ||
    category === 'daily-report'
  ) {
    return [];
  }
  const requiresActiveOnly = category === 'pb-kompensasi' || category === 'surat-pkwt';
  const scoped = requiresActiveOnly ? employees.filter(isEmployeeActive) : employees;
  return sortEmployeesByName(scoped);
}

export async function buildBatchRequestsPdf(
  params: BuildBatchRequestsPdfParams,
): Promise<GeneratedBatchEmployeesPdfResult> {
  const {
    requests,
    categoryCatalog,
    companyName,
    workWeekSummary,
    employees = [],
    jobRoles = [],
    filename: customFilename,
    title: customTitle,
  } = params;

  if (requests.length === 0) {
    throw new Error('Belum ada dokumen yang dipilih untuk digabungkan ke PDF.');
  }

  const firstDate = requests[0]?.requestDate || '';
  const filename =
    customFilename ??
    (requests.length === 1
      ? buildSubmissionPdfFilename({
          request: requests[0],
          categoryCatalog,
        })
      : buildBatchPdfFilename({
          category: categoryCatalog.category,
          categoryLabel: categoryCatalog.label,
          scopeLabel: `Bulk-${requests.length}-Dokumen`,
          dateIso: firstDate,
        }));
  const title =
    customTitle ?? `${categoryCatalog.label} — Bulk (${requests.length})`;

  if (categoryCatalog.category === 'form-checklist') {
    const boxes: FormChecklistBoxInput[] = requests.map((req) => {
      const d = req.details as Extract<
        SubmissionRequest,
        { category: 'form-checklist' }
      >['details'];
      return {
        fullName: req.employee.fullName,
        employeeNumber: req.employee.employeeNumber ?? '',
        position: req.employee.position,
        department: req.employee.department,
        joinDate: d.joinDate,
        requestDate: req.requestDate,
        representativeName: d.representativeName ?? '',
        representativeTitle: d.representativeTitle ?? '',
        checklistItems: d.checklistItems,
        isBlankTemplate: false,
      };
    });

    const settings = getDocumentPrintSettingsSnapshot();
    const built = withPdfChromeOptions(settings, () =>
      withPdfFontFamily(params.fontFamily ?? settings.fontFamily, () =>
        buildFormChecklistBatchPdf({
          boxes,
          companyName,
          filename,
          title,
        }),
      ),
    );
    const blobBytes = new Uint8Array(built.bytes);
    return {
      bytes: built.bytes,
      blob: new Blob([blobBytes], { type: 'application/pdf' }),
      filename: built.filename,
      mimeType: 'application/pdf',
      pageCount: built.pageCount,
      employeeCount: requests.length,
      title: built.title,
    };
  }

  if (
    categoryCatalog.category === 'izin-sakit' &&
    requests.every(
      (req) =>
        req.category === 'izin-sakit' &&
        resolveIzinSakitApprovalMode(req.details.approvalMode) === 'hr-only',
    )
  ) {
    const boxes: IzinSakitBoxInput[] = requests.map((req) => {
      const d = req.details as Extract<
        SubmissionRequest,
        { category: 'izin-sakit' }
      >['details'];
      const hasName = Boolean(req.employee.fullName.trim());
      return {
        fullName: req.employee.fullName,
        employeeNumber: req.employee.employeeNumber ?? '',
        position: req.employee.position,
        department: req.employee.department,
        typeCode: d.typeCode,
        startDate: d.startDate,
        endDate: d.endDate,
        workingDays: d.workingDays,
        hasDoctorNote: Boolean(d.hasDoctorNote),
        isInpatient: Boolean(d.isInpatient),
        reason: d.reason,
        attachmentNote: d.attachmentNote ?? '',
        contactDuringAbsence: d.contactDuringAbsence ?? '',
        handoverTo: d.handoverTo ?? '',
        requestDate: req.requestDate,
        isBlankTemplate: !hasName,
      };
    });

    const settings = getDocumentPrintSettingsSnapshot();
    const built = withPdfChromeOptions(settings, () =>
      withPdfFontFamily(params.fontFamily ?? settings.fontFamily, () =>
        buildIzinSakitHrOnlyBatchPdf({
          boxes,
          companyName,
          filename,
          title,
        }),
      ),
    );
    const blobBytes = new Uint8Array(built.bytes);
    return {
      bytes: built.bytes,
      blob: new Blob([blobBytes], { type: 'application/pdf' }),
      filename: built.filename,
      mimeType: 'application/pdf',
      pageCount: built.pageCount,
      employeeCount: requests.length,
      title: built.title,
    };
  }

  const mergedDoc = await PDFDocument.create();
  mergedDoc.setTitle(title);
  mergedDoc.setAuthor(companyName);

  for (const request of requests) {
    const activeSubtype =
      categoryCatalog.subtypes.find((s) => s.code === request.details.typeCode) ??
      categoryCatalog.subtypes.find((s) => s.active) ??
      categoryCatalog.subtypes[0];

    const matchedEmployee =
      employees.length > 0
        ? findMatchingEmployeeForDocument(employees, request.employee)
        : null;

    const repDetails = request.details as {
      representativeEmployeeNumber?: string;
      representativeName?: string;
    };
    const matchedRepresentative =
      employees.length > 0 && 'representativeName' in request.details
        ? (findMatchingEmployeeByCodeOrName(employees, {
            employeeNumber: repDetails.representativeEmployeeNumber,
            name:
              repDetails.representativeName?.trim() ||
              PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName,
          }) ?? null)
        : null;

    const supervisorDetails = resolveEmployeeDirectSupervisorDetails({
      employee: matchedEmployee,
      employees,
      jobRoles,
    });
    const usesDeptApprover =
      request.category === 'permohonan-cuti' ||
      request.category === 'izin-masuk-terlambat' ||
      request.category === 'izin-keluar' ||
      request.category === 'izin-sakit' ||
      request.category === 'izin-tidak-masuk-kerja' ||
      request.category === 'lupa-absen' ||
      request.category === 'dispensasi-karyawan';
    const hierarchyApprover = usesDeptApprover
      ? resolveDispensasiApprover({
          department: matchedEmployee?.department || request.employee.department,
          position: matchedEmployee?.position || request.employee.position,
          employees,
          roles: jobRoles,
        })
      : null;

    const singlePdf = generatePdfDocument({
      kind: 'submission-document',
      request,
      categoryCatalog,
      companyName,
      subtypeLabel: activeSubtype?.label ?? categoryCatalog.label,
      requiresAttachment: activeSubtype?.requiresAttachment ?? false,
      workWeekSummary,
      employeeRecord: matchedEmployee,
      representativeRecord: matchedRepresentative,
      supervisorName:
        (usesDeptApprover
          ? hierarchyApprover?.name || supervisorDetails.supervisorName
          : supervisorDetails.supervisorName) || null,
      supervisorPosition:
        (usesDeptApprover
          ? hierarchyApprover?.title || supervisorDetails.supervisorPosition
          : supervisorDetails.supervisorPosition) || null,
      employees,
      jobRoles,
      fontFamily: params.fontFamily,
    });

    const srcDoc = await PDFDocument.load(singlePdf.bytes);
    const copiedPages = await mergedDoc.copyPages(srcDoc, srcDoc.getPageIndices());
    for (const page of copiedPages) {
      mergedDoc.addPage(page);
    }
  }

  const mergedBytes = await mergedDoc.save();
  const pageCount = mergedDoc.getPageCount();
  const blobBytes = new Uint8Array(mergedBytes);

  return {
    bytes: mergedBytes,
    blob: new Blob([blobBytes], { type: 'application/pdf' }),
    filename,
    mimeType: 'application/pdf',
    pageCount,
    employeeCount: requests.length,
    title,
  };
}

export async function buildBatchEmployeesPdf(
  params: BuildBatchEmployeesPdfParams,
): Promise<GeneratedBatchEmployeesPdfResult> {
  const {
    categoryCatalog,
    employees,
    jobRoles = [],
    templateValues,
    companyName,
    workWeek,
    holidays,
    workWeekSummary,
    todayIso,
    existingDocuments = [],
    registerEntries = [],
  } = params;

  const targetEmployees = resolveBatchTargetEmployees(categoryCatalog.category, employees);
  if (targetEmployees.length === 0) {
    throw new Error('Belum ada data karyawan di Database Karyawan untuk dicetak.');
  }

  const baseValues = templateValues ?? buildInitialDocumentValues(categoryCatalog);
  const filename = buildBatchPdfFilename({
    category: categoryCatalog.category,
    categoryLabel: categoryCatalog.label,
    scopeLabel: 'Semua-Karyawan',
    dateIso: baseValues.requestDate,
    fallbackDateIso: todayIso,
  });
  const title = `${categoryCatalog.label} — Semua Karyawan (${targetEmployees.length})`;

  // Dedicated 4-up A4 boxed layout for Form Checklist
  if (categoryCatalog.category === 'form-checklist') {
    const boxes: FormChecklistBoxInput[] = targetEmployees.map((emp) => {
      const resolved = toSubmissionEmployee(emp);
      return {
        fullName: resolved.fullName,
        employeeNumber: resolved.employeeNumber ?? '',
        position: resolved.position,
        department: resolved.department,
        joinDate: emp.joinDate || emp.employmentStartDate || baseValues.joinDate,
        requestDate: baseValues.requestDate || todayIso,
        representativeName: baseValues.representativeName,
        representativeTitle: baseValues.representativeTitle,
        checklistItems: baseValues.checklistItems,
        isBlankTemplate: false,
      };
    });

    const settings = getDocumentPrintSettingsSnapshot();
    const built = withPdfChromeOptions(settings, () =>
      withPdfFontFamily(settings.fontFamily, () =>
        buildFormChecklistBatchPdf({
          boxes,
          companyName,
          filename,
          title,
        }),
      ),
    );
    const blobBytes = new Uint8Array(built.bytes);
    return {
      bytes: built.bytes,
      blob: new Blob([blobBytes], { type: 'application/pdf' }),
      filename: built.filename,
      mimeType: 'application/pdf',
      pageCount: built.pageCount,
      employeeCount: targetEmployees.length,
      title: built.title,
    };
  }

  // Dedicated 6-up A4 boxed layout for HR-only Form Izin Sakit
  if (
    categoryCatalog.category === 'izin-sakit' &&
    resolveIzinSakitApprovalMode(baseValues.izinSakitApprovalMode) === 'hr-only'
  ) {
    const workingDayCalc = calculateWorkingDays({
      startDate: baseValues.startDate,
      endDate: baseValues.endDate,
      workWeek,
      holidays,
    });
    const resolvedWorkingDays = workingDayCalc.valid ? workingDayCalc.workingDays : 0;

    const boxes: IzinSakitBoxInput[] = targetEmployees.map((emp) => {
      const resolved = toSubmissionEmployee(emp);
      return {
        fullName: resolved.fullName,
        employeeNumber: resolved.employeeNumber ?? '',
        employeeRecord: emp,
        position: resolved.position,
        department: resolved.department,
        typeCode: baseValues.typeCode,
        startDate: baseValues.startDate,
        endDate: baseValues.endDate,
        workingDays: resolvedWorkingDays,
        hasDoctorNote: baseValues.hasDoctorNote,
        isInpatient: baseValues.isInpatient,
        reason: baseValues.reason,
        attachmentNote: baseValues.attachmentNote,
        contactDuringAbsence: baseValues.contactDuringAbsence,
        handoverTo: baseValues.handoverTo,
        requestDate: baseValues.requestDate || todayIso,
        isBlankTemplate: false,
      };
    });

    const settings = getDocumentPrintSettingsSnapshot();
    const built = withPdfChromeOptions(settings, () =>
      withPdfFontFamily(settings.fontFamily, () =>
        buildIzinSakitHrOnlyBatchPdf({
          boxes,
          companyName,
          filename,
          title,
        }),
      ),
    );
    const blobBytes = new Uint8Array(built.bytes);
    return {
      bytes: built.bytes,
      blob: new Blob([blobBytes], { type: 'application/pdf' }),
      filename: built.filename,
      mimeType: 'application/pdf',
      pageCount: built.pageCount,
      employeeCount: targetEmployees.length,
      title: built.title,
    };
  }

  const supportsSegmented = supportsSegmentedLetterNumber(categoryCatalog.category);
  const baseAutoParts = supportsSegmented
    ? computeAutoLetterNumberParts({
        category: categoryCatalog.category,
        dateIso: baseValues.requestDate || todayIso,
        fallbackDateIso: todayIso,
        existingDocuments,
        registerEntries,
      })
    : undefined;

  const previewRequests: SubmissionRequest[] = targetEmployees.map((emp, idx) => {
    const empValues = buildBulkEmployeeFormValues({
      categoryCatalog,
      baseValues,
      employee: emp,
      todayIso,
      allEmployees: employees,
      jobRoles,
    });

    const itemEffectiveDate =
      categoryCatalog.category === 'surat-pkwt'
        ? empValues.startDate
        : categoryCatalog.category === 'pakta-integritas'
          ? empValues.effectiveDate
          : empValues.requestDate;

    const itemAutoParts = supportsSegmented
      ? computeAutoLetterNumberParts({
          category: categoryCatalog.category,
          dateIso: itemEffectiveDate,
          fallbackDateIso: todayIso,
          existingDocuments,
          registerEntries,
        })
      : undefined;

    const { values: seqValues, autoParts: resolvedAutoParts } =
      buildBulkSequentialValues({
        category: categoryCatalog.category,
        itemValues: empValues,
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

    return buildUnsavedPreviewSubmissionRequest({
      categoryCatalog,
      values: seqValues,
      workingDays: workingDayCalc.valid ? workingDayCalc.workingDays : 0,
      autoLetterParts: resolvedAutoParts,
      preserveHrOnlyEmployee: true,
    });
  });

  return buildBatchRequestsPdf({
    requests: previewRequests,
    categoryCatalog,
    companyName,
    workWeekSummary,
    employees,
    jobRoles,
    filename,
    title,
  });
}
