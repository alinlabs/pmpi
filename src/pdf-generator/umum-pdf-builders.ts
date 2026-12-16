import type { jsPDF } from 'jspdf';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import {
  buildEmployeePermissionProse,
  resolveDispensasiEmployeeId,
  type EmployeePermissionSubmissionRequest,
} from '../features/documents/dispensasi-pdf-helpers';
import {
  formatIndonesianWeekdayRange,
  formatNominalTaliAsih,
  formatPersonNameOrDots,
  formatUmumCityDateLine,
  formatUmumDateOrDots,
  getOfficialUmumFormMeta,
  PTK_EMPLOYMENT_TYPE_OPTIONS,
  resolveIzinSakitApprovalMode,
  resolveIzinSakitFlags,
  resolveSpLevelNumber,
  resolveTaliAsihCheckedAttachments,
  TALI_ASIH_ATTACHMENT_OPTIONS,
} from '../features/documents/umum-form-helpers';
import { PMPI_OFFICIAL_ENTITY } from '../features/documents/hrga-legal-helpers';
import { resolveHrgaSummonDeadlineText } from '../features/documents/hrga-summon-helpers';
import { formatWorkingDaysLabel } from '../lib/formatters';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import type { GeneratedHrgaPdfResult } from './hrga-pdf-builders';
import {
  createA4PdfDoc,
  drawRichCenteredLine,
  drawRichParagraph,
  FORM_A4_LAYOUT,
  PDF_COLORS,
  toPdfSafeText,
} from './pdf-layout';
import {
  buildBatchPdfFilename,
  buildSubmissionPdfFilename,
} from './pdf-filename';
import type { SubmissionDocumentPdfPayload } from './types';

function makePdfFilename(request: SubmissionRequest): string {
  return buildSubmissionPdfFilename({ request });
}

function drawVectorCheckbox(
  doc: jsPDF,
  x: number,
  baselineY: number,
  checked: boolean,
  size = 3.3,
): void {
  const boxY = baselineY - size + 0.5;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.28);
  doc.rect(x, boxY, size, size);

  if (checked) {
    doc.setDrawColor(...PDF_COLORS.inkBlack);
    doc.setLineWidth(0.5);
    doc.line(x + 0.65, boxY + size * 0.54, x + size * 0.42, boxY + size * 0.8);
    doc.line(x + size * 0.42, boxY + size * 0.8, x + size * 0.84, boxY + size * 0.22);
    doc.setLineWidth(0.28);
  }
}

function drawOfficialFormHeader(
  doc: jsPDF,
  params: {
    formCode: string;
    effectiveDateLabel: string;
    title: string;
    subtitle?: string;
    documentNumber?: string;
  },
): number {
  const { leftX, rightX, centerX, contentWidthMm } = FORM_A4_LAYOUT;
  const logoW = 44;
  const logoH = logoW / (640 / 136); // ~9.35mm

  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', leftX, 10, logoW, logoH);

  // Top-right Doc Control Box
  const hasSavedRef = Boolean(
    params.documentNumber && !params.documentNumber.endsWith('-PRATINJAU'),
  );
  const boxW = 56;
  const boxX = rightX - boxW;
  const boxY = 9.5;
  const boxH = hasSavedRef ? 13.8 : 11.2;
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(boxX, boxY, boxW, boxH);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(params.formCode), boxX + 2.2, boxY + 4.3);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(`Effective Date : ${params.effectiveDateLabel}`),
    boxX + 2.2,
    boxY + 8.3,
  );

  if (hasSavedRef && params.documentNumber) {
    doc.setFontSize(7.0);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(toPdfSafeText(`Ref : ${params.documentNumber}`), boxX + 2.2, boxY + 12.1);
  }

  const ruleY = 25;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.45);
  doc.line(leftX, ruleY, rightX, ruleY);

  let y = ruleY + 6.5;
  let titleFontSize = params.title.length > 44 ? 10.2 : 11.5;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(titleFontSize);
  while (titleFontSize > 8.8 && doc.getTextWidth(toPdfSafeText(params.title)) > contentWidthMm) {
    titleFontSize -= 0.4;
    doc.setFontSize(titleFontSize);
  }
  drawRichCenteredLine(doc, {
    text: `**__${params.title}__**`,
    centerX,
    y,
    fontSize: titleFontSize,
  });

  if (params.subtitle) {
    y += 4.6;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(params.subtitle), centerX, y, { align: 'center' });
  }

  return y + 6.5;
}

function drawColonRow(
  doc: jsPDF,
  params: {
    label: string;
    value: string;
    labelX: number;
    colonX: number;
    valueX: number;
    rightX: number;
    y: number;
    fontSize?: number;
    lineHeightMm?: number;
    valueStyle?: 'normal' | 'bold';
  },
): number {
  const fontSize = params.fontSize ?? 9.5;
  const lineHeightMm = params.lineHeightMm ?? 4.4;
  const maxWidth = Math.max(20, params.rightX - params.valueX);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(params.label), params.labelX, params.y);
  doc.text(':', params.colonX, params.y);

  doc.setFont(PDF_FONT_FAMILY, params.valueStyle ?? 'normal');
  const safeVal = toPdfSafeText(params.value || '................................');
  const lines = doc.splitTextToSize(safeVal, maxWidth) as string[];
  lines.forEach((line, idx) => {
    doc.text(line, params.valueX, params.y + idx * lineHeightMm);
  });

  return params.y + Math.max(1, lines.length) * lineHeightMm + 1.0;
}

function drawLabeledBox(
  doc: jsPDF,
  params: {
    x: number;
    y: number;
    width: number;
    minHeight: number;
    title: string;
    content: string;
    extraLines?: readonly { label: string; value: string }[];
  },
): number {
  const fontSize = 9.2;
  const lineHeightMm = 4.3;
  const innerW = params.width - 6;

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(fontSize);
  const contentText = toPdfSafeText(params.content.trim() || '-');
  const mainLines = doc.splitTextToSize(contentText, innerW) as string[];

  const extraRendered: string[] = [];
  for (const extra of params.extraLines ?? []) {
    if (!extra.value.trim()) continue;
    const wrapped = doc.splitTextToSize(
      toPdfSafeText(`${extra.label}: ${extra.value.trim()}`),
      innerW,
    ) as string[];
    extraRendered.push(...wrapped);
  }

  const totalTextH =
    (mainLines.length + (extraRendered.length > 0 ? extraRendered.length + 0.5 : 0)) *
    lineHeightMm;
  const boxH = Math.max(params.minHeight, 8.5 + totalTextH + 3.5);

  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(params.x, params.y, params.width, boxH);

  // Shaded title header bar
  doc.setFillColor(...PDF_COLORS.surfaceHeader);
  doc.rect(params.x, params.y, params.width, 6.2, 'FD');

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(params.title), params.x + 3, params.y + 4.3);

  let textY = params.y + 10.6;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(fontSize);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  for (const line of mainLines) {
    doc.text(line, params.x + 3, textY);
    textY += lineHeightMm;
  }

  if (extraRendered.length > 0) {
    textY += 1.6;
    doc.setFontSize(8.6);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    for (const line of extraRendered) {
      doc.text(line, params.x + 3, textY);
      textY += 4.0;
    }
  }

  return params.y + boxH + 4;
}

interface OfficialSignatureColumn {
  header: string;
  roleTitle?: string;
  signerName?: string;
}

function drawSignatureGrid(
  doc: jsPDF,
  params: {
    x: number;
    y: number;
    width: number;
    columns: readonly OfficialSignatureColumn[];
    boxHeight?: number;
    cityDateText?: string;
  },
): number {
  let y = params.y;
  if (params.cityDateText) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(params.cityDateText), params.x + params.width, y, {
      align: 'right',
    });
    y += 4.2;
  }

  const count = Math.max(1, params.columns.length);
  const colW = params.width / count;
  const boxH = params.boxHeight ?? 29;

  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(params.x, y, params.width, boxH);

  params.columns.forEach((col, idx) => {
    const colX = params.x + idx * colW;
    if (idx > 0) {
      doc.line(colX, y, colX, y + boxH);
    }

    const centerX = colX + colW / 2;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(col.header), centerX, y + 5, { align: 'center' });

    if (col.roleTitle) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.4);
      doc.text(toPdfSafeText(col.roleTitle), centerX, y + 9.2, { align: 'center' });
    }

    const nameY = y + boxH - 4.2;
    const cleanName = col.signerName?.trim()
      ? formatContractPersonName(col.signerName)
      : '';
    doc.setFont(PDF_FONT_FAMILY, cleanName ? 'bold' : 'normal');
    doc.setFontSize(8.8);
    doc.text(
      toPdfSafeText(cleanName ? `( ${cleanName} )` : '( ................................ )'),
      centerX,
      nameY,
      { align: 'center' },
    );
  });

  return y + boxH + 3;
}

function drawPlainSignatureColumns(
  doc: jsPDF,
  params: {
    x: number;
    y: number;
    width: number;
    columns: readonly OfficialSignatureColumn[];
    gapHeightMm?: number;
    cityDateText?: string;
  },
): number {
  let y = params.y;
  if (params.cityDateText) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(params.cityDateText), params.x + params.width, y, {
      align: 'right',
    });
    y += 5.5;
  }

  const count = Math.max(1, params.columns.length);
  const colW = params.width / count;
  const gapH = params.gapHeightMm ?? 21;

  params.columns.forEach((col, idx) => {
    const centerX = params.x + idx * colW + colW / 2;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(col.header), centerX, y, { align: 'center' });

    if (col.roleTitle) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.8);
      doc.text(toPdfSafeText(col.roleTitle), centerX, y + 4.3, { align: 'center' });
    }

    const nameY = y + gapH;
    const cleanName = col.signerName?.trim()
      ? formatContractPersonName(col.signerName)
      : '';
    doc.setFont(PDF_FONT_FAMILY, cleanName ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.text(
      toPdfSafeText(cleanName ? `( ${cleanName} )` : '( ................................ )'),
      centerX,
      nameY,
      { align: 'center' },
    );
  });

  return y + gapH + 4;
}

function drawFormFooter(doc: jsPDF, formCode: string, rightText?: string): number {
  const { leftX, rightX, footerYMm } = FORM_A4_LAYOUT;
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(toPdfSafeText(formCode), leftX, footerYMm);
    doc.text(
      toPdfSafeText(rightText ?? `${PMPI_OFFICIAL_ENTITY.companyNameFull} · Hal ${p}/${totalPages}`),
      rightX,
      footerYMm,
      { align: 'right' },
    );
  }
  return totalPages;
}

// ---------------------------------------------------------------------------
// Shared Unboxed Formal Prose Renderer (Cuti, Semua Izin, & Dispensasi)
// ---------------------------------------------------------------------------
function buildStandardPermissionPdf(params: {
  request: EmployeePermissionSubmissionRequest;
  companyName: string;
  subtypeLabel?: string;
  employeeRecord?: EmployeeRecord | null;
  supervisorName?: string | null;
  izinSakitFlags?: { hasDoctorNote: boolean; isInpatient: boolean };
}): GeneratedHrgaPdfResult {
  const { request, companyName, subtypeLabel, employeeRecord, supervisorName, izinSakitFlags } =
    params;
  const meta = getOfficialUmumFormMeta(request.category)!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  let y = drawOfficialFormHeader(doc, {
    formCode: meta.formCode,
    effectiveDateLabel: meta.effectiveDateLabel,
    title: meta.officialTitle,
    documentNumber: request.documentNumber,
  });

  const { leftX, rightX, contentWidthMm: width } = FORM_A4_LAYOUT;
  const prose = buildEmployeePermissionProse({
    request,
    subtypeLabel,
    employeeRecord,
    izinSakitFlags,
  });

  y += 2;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(prose.introLine), leftX, y);
  y += 6.5;

  for (const row of prose.identityRows) {
    y = drawColonRow(doc, {
      label: row.label,
      value: row.value,
      labelX: leftX + 6,
      colonX: leftX + 32,
      valueX: leftX + 35.5,
      rightX,
      y,
      fontSize: 10,
      lineHeightMm: 4.5,
      valueStyle: row.bold ? 'bold' : 'normal',
    });
  }

  y += 4.5;
  y = drawRichParagraph(doc, {
    text: prose.applicationParagraph,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 10,
    lineHeightMm: 4.8,
    align: 'justify',
    spaceAfterMm: 4.5,
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  const measuredReasonW = doc.getTextWidth(toPdfSafeText(prose.reasonLabel));
  const maxExtraW = prose.extraDetails.reduce((max, item) => {
    doc.setFontSize(9.6);
    return Math.max(max, doc.getTextWidth(toPdfSafeText(item.label)));
  }, 0);
  const detailColonX = Math.max(leftX + 43, leftX + Math.max(measuredReasonW, maxExtraW) + 2.5);
  const detailValueX = detailColonX + 3.5;

  y = drawColonRow(doc, {
    label: prose.reasonLabel,
    value: prose.reasonValue,
    labelX: leftX,
    colonX: detailColonX,
    valueX: detailValueX,
    rightX,
    y,
    fontSize: 10,
    lineHeightMm: 4.7,
  });

  if (prose.extraDetails.length > 0) {
    y += 1.5;
    for (const detail of prose.extraDetails) {
      y = drawColonRow(doc, {
        label: detail.label,
        value: detail.value,
        labelX: leftX,
        colonX: detailColonX,
        valueX: detailValueX,
        rightX,
        y,
        fontSize: 9.6,
        lineHeightMm: 4.4,
      });
    }
  }

  y += 4.5;
  y = drawRichParagraph(doc, {
    text: prose.closingParagraph,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 10,
    lineHeightMm: 4.8,
    align: 'justify',
    spaceAfterMm: 8.5,
  });

  const sigBottomY = drawPlainSignatureColumns(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(PMPI_OFFICIAL_ENTITY.cityName, request.requestDate),
    columns: [
      {
        header: 'Pemohon,',
        roleTitle: request.employee.position?.trim() || 'Karyawan',
        signerName: request.employee.fullName,
      },
      {
        header: 'Menyetujui,',
        roleTitle: 'Atasan Langsung',
        signerName: supervisorName?.trim() || undefined,
      },
    ],
  });

  const tembusanLines = prose.tembusanText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const tembusanY = Math.min(271, sigBottomY + 5);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  tembusanLines.forEach((line, index) => {
    doc.text(toPdfSafeText(line), leftX, tembusanY + index * 4.3);
  });

  const pageCount = drawFormFooter(
    doc,
    `${meta.formCode} (Effective Date : ${meta.effectiveDateLabel})`,
  );
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 1. PMPI-HRD-FRM-01-001 — Permohonan Cuti Tahunan & Izin Tidak Masuk Kerja
// ---------------------------------------------------------------------------
function buildPermohonanCutiPdf(
  request: Extract<SubmissionRequest, { category: 'permohonan-cuti' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
  });
}

// ---------------------------------------------------------------------------
// 2. PMPI-HRD-FRM-01-002 — Form Izin Masuk Terlambat
// ---------------------------------------------------------------------------
function buildIzinMasukTerlambatPdf(
  request: Extract<SubmissionRequest, { category: 'izin-masuk-terlambat' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
  });
}

// ---------------------------------------------------------------------------
// 3. PMPI-HRD-FRM-01-003 — Form Izin Keluar
// ---------------------------------------------------------------------------
function buildIzinKeluarPdf(
  request: Extract<SubmissionRequest, { category: 'izin-keluar' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
  });
}

// ---------------------------------------------------------------------------
// 4. PMPI-HRD-FRM-01-004 — Form Izin Sakit (Full & 4-per-A4 HR-Only)
// ---------------------------------------------------------------------------
export interface IzinSakitBoxInput {
  fullName?: string;
  employeeNumber?: string;
  employeeRecord?: Pick<EmployeeRecord, 'employeeCode' | 'nationalId'> | null;
  position?: string;
  department?: string;
  typeCode?: string;
  startDate?: string;
  endDate?: string;
  workingDays?: number;
  hasDoctorNote?: boolean;
  isInpatient?: boolean;
  reason?: string;
  attachmentNote?: string;
  contactDuringAbsence?: string;
  handoverTo?: string;
  requestDate?: string;
  documentNumber?: string;
  isBlankTemplate?: boolean;
}

function drawIzinSakitHrOnlyBox(
  doc: jsPDF,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  input: IzinSakitBoxInput,
): void {
  const padX = 2.2;
  const innerX = boxX + padX;
  const innerW = boxW - padX * 2;
  const rightEdge = innerX + innerW;
  const meta = getOfficialUmumFormMeta('izin-sakit')!;

  // Header inside quadrant
  const logoW = 22;
  const logoH = logoW / (640 / 136);
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', innerX, boxY + 1.8, logoW, logoH);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(meta.officialTitle), rightEdge, boxY + 4.4, {
    align: 'right',
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(5.8);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(`${meta.formCode} · Rekap HRD`),
    rightEdge,
    boxY + 7.2,
    { align: 'right' },
  );

  const headerRuleY = boxY + 8.5;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.28);
  doc.line(innerX, headerRuleY, rightEdge, headerRuleY);

  // Identity & leave date frame
  const isBlank = Boolean(input.isBlankTemplate);
  const fullName =
    !isBlank && input.fullName?.trim()
      ? formatContractPersonName(input.fullName)
      : '';
  const employeeId = !isBlank
    ? resolveDispensasiEmployeeId(input.employeeNumber, input.employeeRecord)
    : '';
  const position = !isBlank ? input.position?.trim() || '' : '';
  const department = !isBlank ? input.department?.trim() || '' : '';
  const emptyDots = '..........................................';

  const frameTop = headerRuleY + 1.6;
  const labelX = innerX + 2.0;
  const colonX = innerX + 20.5;
  const valX = innerX + 22.4;
  const maxValW = rightEdge - 1.8 - valX;

  const dateText =
    !isBlank && input.startDate && input.endDate
      ? `${formatUmumDateOrDots(input.startDate)} s/d ${formatUmumDateOrDots(input.endDate)}`
      : !isBlank && input.startDate
        ? formatUmumDateOrDots(input.startDate)
        : '................ s/d ................';

  const weekdayText =
    !isBlank && (input.startDate || input.endDate)
      ? formatIndonesianWeekdayRange(input.startDate, input.endDate)
      : emptyDots;

  const daysText =
    !isBlank && (input.workingDays ?? 0) > 0
      ? formatWorkingDaysLabel(input.workingDays ?? 0)
      : '........ hari kerja';

  const rows: Array<{ label: string; value: string; bold?: boolean }> = [
    { label: 'Nama', value: fullName || emptyDots, bold: Boolean(fullName) },
    { label: 'ID Karyawan', value: employeeId || emptyDots },
    {
      label: 'Jabatan / Dept',
      value: [position, department].filter(Boolean).join(' / ') || emptyDots,
    },
    {
      label: 'Tgl. Izin Sakit',
      value: dateText,
      bold: !isBlank && Boolean(input.startDate),
    },
    { label: 'Hari', value: weekdayText },
    { label: 'Jumlah Hari', value: daysText },
  ];

  let ry = frameTop + 3.7;
  const rowStep = 3.85;
  rows.forEach((row) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(row.label), labelX, ry);
    doc.text(':', colonX, ry);

    doc.setFont(PDF_FONT_FAMILY, row.bold ? 'bold' : 'normal');
    const safeVal = toPdfSafeText(row.value);
    const wrapped = doc.splitTextToSize(safeVal, maxValW) as string[];
    doc.text(wrapped[0] ?? safeVal, valX, ry);
    ry += rowStep;
  });

  // Checkboxes: Surat dokter & Opname selalu dikosongkan untuk formulir cetak Rekap HRD
  ry += 0.2;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Surat dokter', labelX, ry);
  doc.text(':', colonX, ry);
  drawVectorCheckbox(doc, valX, ry, false, 2.5);
  doc.text('Ada', valX + 3.6, ry);
  drawVectorCheckbox(doc, valX + 21, ry, false, 2.5);
  doc.text('Tidak ada', valX + 24.6, ry);
  ry += 4.0;

  doc.text('Opname', labelX, ry);
  doc.text(':', colonX, ry);
  drawVectorCheckbox(doc, valX, ry, false, 2.5);
  doc.text('Tidak opname', valX + 3.6, ry);
  drawVectorCheckbox(doc, valX + 24.5, ry, false, 2.5);
  doc.text('Ada (Rawat Inap)', valX + 28.1, ry);
  ry += 2.3;

  const frameH = ry - frameTop;
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.24);
  doc.rect(innerX, frameTop, innerW, frameH);

  // Keterangan Sakit box (mengisi ruang hingga bagian bawah karena tanpa tanda tangan)
  const ketY = frameTop + frameH + 1.6;
  const ketBottom = boxY + boxH - 6.6;
  const ketH = Math.max(20, ketBottom - ketY);
  const headerBarH = 4.6;

  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.24);
  doc.rect(innerX, ketY, innerW, ketH);
  doc.setFillColor(...PDF_COLORS.surfaceHeader);
  doc.rect(innerX, ketY, innerW, headerBarH, 'FD');

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Keterangan Sakit', innerX + 2.2, ketY + 3.25);

  const ketTextTop = ketY + headerBarH + 3.6;
  const ketMaxW = innerW - 4.4;
  if (isBlank) {
    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.2);
    doc.setLineDashPattern([0.8, 0.9], 0);
    for (let lineIdx = 0; lineIdx < 5; lineIdx++) {
      const ly = ketTextTop + 1.0 + lineIdx * 5.6;
      if (ly < ketY + ketH - 2.2) {
        doc.line(innerX + 2.2, ly, rightEdge - 2.2, ly);
      }
    }
    doc.setLineDashPattern([], 0);
  } else {
    const mainReason = toPdfSafeText(input.reason?.trim() || '-');
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    const reasonLines = doc.splitTextToSize(mainReason, ketMaxW) as string[];
    const extraLines: string[] = [];
    const extras = [
      input.attachmentNote?.trim()
        ? `Lampiran: ${input.attachmentNote.trim()}`
        : '',
      input.contactDuringAbsence?.trim()
        ? `Kontak: ${input.contactDuringAbsence.trim()}`
        : '',
      input.handoverTo?.trim()
        ? `Pengalihan tugas: ${formatContractPersonName(input.handoverTo)}`
        : '',
    ].filter(Boolean);
    for (const extra of extras) {
      const wrapped = doc.splitTextToSize(toPdfSafeText(extra), ketMaxW) as string[];
      extraLines.push(...wrapped);
    }

    let ty = ketTextTop;
    const maxTy = ketY + ketH - 2.0;
    const lineH = 3.2;
    for (const line of reasonLines) {
      if (ty > maxTy) break;
      doc.text(line, innerX + 2.2, ty);
      ty += lineH;
    }
    if (extraLines.length > 0 && ty + 1.0 <= maxTy) {
      ty += 0.8;
      doc.setFontSize(6.0);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      for (const line of extraLines) {
        if (ty > maxTy) break;
        doc.text(line, innerX + 2.2, ty);
        ty += 2.9;
      }
    }
  }

  // Short HR recap note (no signatures: no employee, no supervisor, no HRGA signature)
  const declY = ketBottom + 2.7;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(5.4);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(
      'Formulir rekap HRD izin sakit tanpa tanda tangan untuk pengarsipan HRGA.',
    ),
    innerX,
    declY,
  );

  // Micro-footer inside box
  const footerY = boxY + boxH - 1.3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(5.2);
  doc.setTextColor(...PDF_COLORS.inkMuted);
  doc.text(
    toPdfSafeText(`${meta.formCode} (Eff. ${meta.effectiveDateLabel})`),
    innerX,
    footerY,
  );
  doc.text(
    toPdfSafeText(
      !isBlank &&
        input.documentNumber &&
        !input.documentNumber.endsWith('-PRATINJAU')
        ? `Ref: ${input.documentNumber}`
        : 'Rekap HRD · Tanpa TTD',
    ),
    rightEdge,
    footerY,
    { align: 'right' },
  );
}

function drawSixUpIzinSakitPages(
  doc: jsPDF,
  boxes: readonly IzinSakitBoxInput[],
): void {
  const marginX = 4;
  const marginY = 4;
  const gapX = 8;
  const gapY = 8;
  const boxW = (210 - marginX * 2 - gapX) / 2; // 97mm
  const boxH = (297 - marginY * 2 - gapY * 2) / 3; // 91mm

  const totalPages = Math.max(1, Math.ceil(boxes.length / 6));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    if (pageIdx > 0) {
      doc.addPage();
    }

    // Subtle dashed lines dividing the A4 sheet into 6 equal cells (2 cols x 3 rows)
    doc.setDrawColor(156, 163, 175);
    doc.setLineWidth(0.25);
    doc.setLineDashPattern([2, 2], 0);
    doc.line(105, 0, 105, 297);
    doc.line(0, 99, 210, 99);
    doc.line(0, 198, 210, 198);
    doc.setLineDashPattern([], 0);

    for (let slot = 0; slot < 6; slot++) {
      const col = slot % 2;
      const row = Math.floor(slot / 2);
      const bx = marginX + col * (boxW + gapX);
      const by = marginY + row * (boxH + gapY);
      const item = boxes[pageIdx * 6 + slot] ?? { isBlankTemplate: true };
      drawIzinSakitHrOnlyBox(doc, bx, by, boxW, boxH, item);
    }
  }
}

export function buildIzinSakitHrOnlyBatchPdf(params: {
  boxes: readonly IzinSakitBoxInput[];
  companyName: string;
  filename?: string;
  title?: string;
}): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('izin-sakit')!;
  const doc = createA4PdfDoc({
    title: params.title ?? `${meta.officialTitle} — Rekap HRD (6/A4)`,
    subject: `${meta.officialTitle} Rekap HRD (6 formulir per 1 lembar A4)`,
    author: params.companyName,
    creator: `${params.companyName} PDF Generator`,
  });

  drawSixUpIzinSakitPages(doc, params.boxes);

  const pageCount = doc.getNumberOfPages();
  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename:
      params.filename ??
      buildBatchPdfFilename({
        category: 'izin-sakit',
        scopeLabel: 'Rekap-HRD',
      }),
    pageCount,
    title: params.title ?? `${meta.officialTitle} — Rekap HRD (6/A4)`,
  };
}

function buildIzinSakitPdf(
  request: Extract<SubmissionRequest, { category: 'izin-sakit' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('izin-sakit')!;
  if (resolveIzinSakitApprovalMode(request.details.approvalMode) === 'hr-only') {
    const doc = createA4PdfDoc({
      title: `${meta.officialTitle} (Rekap HRD) - ${request.documentNumber}`,
      author: companyName,
    });

    const hasEmployee = Boolean(request.employee.fullName.trim());
    const firstBox: IzinSakitBoxInput = hasEmployee
      ? {
          fullName: request.employee.fullName,
          employeeNumber: request.employee.employeeNumber ?? '',
          employeeRecord,
          position: request.employee.position,
          department: request.employee.department,
          typeCode: request.details.typeCode,
          startDate: request.details.startDate,
          endDate: request.details.endDate,
          workingDays: request.details.workingDays,
          hasDoctorNote: Boolean(request.details.hasDoctorNote),
          isInpatient: Boolean(request.details.isInpatient),
          reason: request.details.reason,
          attachmentNote: request.details.attachmentNote ?? '',
          contactDuringAbsence: request.details.contactDuringAbsence ?? '',
          handoverTo: request.details.handoverTo ?? '',
          requestDate: request.requestDate,
          isBlankTemplate: false,
        }
      : { isBlankTemplate: true };

    drawSixUpIzinSakitPages(doc, [
      firstBox,
      { isBlankTemplate: true },
      { isBlankTemplate: true },
      { isBlankTemplate: true },
      { isBlankTemplate: true },
      { isBlankTemplate: true },
    ]);
    const pageCount = doc.getNumberOfPages();
    return {
      bytes: new Uint8Array(doc.output('arraybuffer')),
      filename: makePdfFilename(request),
      pageCount,
      title: `${meta.officialTitle} Rekap HRD (${request.documentNumber})`,
    };
  }

  const izinSakitFlags = resolveIzinSakitFlags({
    typeCode: request.details.typeCode,
    hasDoctorNote: request.details.hasDoctorNote,
    isInpatient: request.details.isInpatient,
    attachmentNote: request.details.attachmentNote,
  });

  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName: fallbackSupervisorName?.trim() || undefined,
    izinSakitFlags,
  });
}

// ---------------------------------------------------------------------------
// 4B. PMPI-HRD-FRM-01-006 — Form Izin Tidak Masuk Kerja (Alasan Manual)
// ---------------------------------------------------------------------------
function buildIzinTidakMasukKerjaPdf(
  request: Extract<SubmissionRequest, { category: 'izin-tidak-masuk-kerja' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
  });
}

// ---------------------------------------------------------------------------
// 5. PMPI-HRD-FRM-01-005 — Pengajuan Tali Asih
// ---------------------------------------------------------------------------
function buildPengajuanTaliAsihPdf(
  request: Extract<SubmissionRequest, { category: 'pengajuan-tali-asih' }>,
  companyName: string,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('pengajuan-tali-asih')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  let y = drawOfficialFormHeader(doc, {
    formCode: meta.formCode,
    effectiveDateLabel: meta.effectiveDateLabel,
    title: meta.officialTitle,
    documentNumber: request.documentNumber,
  });

  const { leftX, rightX, contentWidthMm: width } = FORM_A4_LAYOUT;

  y = drawColonRow(doc, {
    label: 'Tanggal pengajuan',
    value: formatUmumDateOrDots(request.requestDate),
    labelX: leftX,
    colonX: leftX + 35,
    valueX: leftX + 38,
    rightX,
    y,
    fontSize: 9.8,
    valueStyle: 'bold',
  });
  y += 2;

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Berdasarkan lampiran yang kami peroleh dari :', leftX, y);
  y += 5.5;

  y = drawColonRow(doc, {
    label: 'Nama',
    value: formatPersonNameOrDots(request.employee.fullName),
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX,
    y,
    fontSize: 9.8,
    valueStyle: request.employee.fullName ? 'bold' : 'normal',
  });
  y = drawColonRow(doc, {
    label: 'Bagian / Departemen',
    value: [request.employee.position, request.employee.department].filter(Boolean).join(' / ') || '................................',
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX,
    y,
    fontSize: 9.8,
  });
  y = drawColonRow(doc, {
    label: 'NIK',
    value: request.employee.employeeNumber || '................................',
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX,
    y,
    fontSize: 9.8,
  });
  y = drawColonRow(doc, {
    label: 'Tanggal Kejadian',
    value: formatUmumDateOrDots(request.details.eventDate),
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX,
    y,
    fontSize: 9.8,
  });
  y = drawColonRow(doc, {
    label: 'Penerima / Hubungan',
    value: request.details.recipientRelation || '................................',
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX,
    y,
    fontSize: 9.8,
  });

  y += 2;
  y = drawRichParagraph(doc, {
    text: `Sesuai dengan kebijakan dari Perusahaan, maka **${PMPI_OFFICIAL_ENTITY.companyNameFull}** memberikan :`,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 9.8,
    lineHeightMm: 4.5,
    spaceAfterMm: 3,
  });

  const benefitOptions: Array<{ code: string; label: string }> = [
    {
      code: 'TALI_ASIH_PERNIKAHAN',
      label: 'Hadiah Pernikahan (pernikahan yang sah menurut UU)',
    },
    {
      code: 'TALI_ASIH_KELAHIRAN',
      label: 'Hadiah Kelahiran (anak pertama dan kedua)',
    },
    {
      code: 'TALI_ASIH_KEDUKAAN',
      label: 'Sumbangan Kematian (suami / istri / anak / orang tua / mertua sesuai KK)',
    },
    {
      code: 'TALI_ASIH_RAWAT_INAP',
      label: 'Santunan Rawat Inap / Musibah',
    },
  ];

  for (const opt of benefitOptions) {
    const checked = request.details.typeCode === opt.code;
    drawVectorCheckbox(doc, leftX + 4, y, checked, 3.3);
    doc.setFont(PDF_FONT_FAMILY, checked ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    const labelLines = doc.splitTextToSize(opt.label, rightX - (leftX + 10)) as string[];
    labelLines.forEach((line, lIdx) => {
      doc.text(line, leftX + 10, y + lIdx * 4.2);
    });
    y += Math.max(1, labelLines.length) * 4.2 + 1.8;
  }

  y += 2;
  y = drawColonRow(doc, {
    label: 'Dengan nominal sejumlah',
    value: formatNominalTaliAsih(request.details.requestedAmount),
    labelX: leftX,
    colonX: leftX + 42,
    valueX: leftX + 45,
    rightX,
    y,
    fontSize: 9.8,
    valueStyle: 'bold',
  });
  y = drawColonRow(doc, {
    label: 'Keterangan Pengajuan',
    value: request.details.reason || '-',
    labelX: leftX,
    colonX: leftX + 42,
    valueX: leftX + 45,
    rightX,
    y,
    fontSize: 9.5,
  });

  y += 2.5;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Untuk kelengkapan pengajuan di atas, kami lampirkan fotocopy dokumen :', leftX, y);
  y += 6;

  const checkedDocs = resolveTaliAsihCheckedAttachments({
    typeCode: request.details.typeCode,
    attachedDocs: request.details.attachedDocs,
    attachmentNote: request.details.attachmentNote,
  });

  TALI_ASIH_ATTACHMENT_OPTIONS.forEach((docOpt, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = leftX + 4 + col * 66;
    const cy = y + row * 6.0;
    const isChecked = checkedDocs.has(docOpt.code);
    drawVectorCheckbox(doc, cx, cy, isChecked, 3.3);
    doc.setFont(PDF_FONT_FAMILY, isChecked ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(docOpt.label, cx + 6, cy);
  });

  y += 14;
  if (request.details.attachmentNote?.trim()) {
    y = drawColonRow(doc, {
      label: 'Catatan Lampiran',
      value: request.details.attachmentNote.trim(),
      labelX: leftX + 4,
      colonX: leftX + 34,
      valueX: leftX + 37,
      rightX,
      y,
      fontSize: 9.2,
    });
    y += 1;
  }

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Atas bantuan dan kerjasamanya, kami ucapkan terima kasih.', leftX, y);
  y += 5.5;

  // Catatan pembayaran box (verbatim rule from official form)
  const noteText =
    'Catatan: Pengajuan dibatasi sampai dengan tanggal 15 dan ditransfer bersamaan dengan gaji bulan pengajuan sedangkan pengajuan diatas tanggal 15 akan ditransfer bersamaan dengan gaji bulan berikutnya.';
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(8.6);
  const noteLines = doc.splitTextToSize(noteText, width - 6) as string[];
  const noteBoxH = noteLines.length * 4.0 + 4.5;
  doc.setFillColor(...PDF_COLORS.surfaceSubtle);
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.25);
  doc.rect(leftX, y, width, noteBoxH, 'FD');
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(noteLines, leftX + 3, y + 4.4);
  y += noteBoxH + 6;

  drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(PMPI_OFFICIAL_ENTITY.cityName, request.requestDate),
    columns: [
      {
        header: 'Dibuat oleh,',
        roleTitle: 'HRGA Manager',
      },
      {
        header: 'Diterima oleh,',
        roleTitle: 'Finance Manager',
      },
    ],
  });

  const pageCount = drawFormFooter(
    doc,
    `${meta.formCode}  Effective Date : ${meta.effectiveDateLabel}`,
  );
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 6 & 7. PMPI-HRD-FRM-01-007 — Form Dispensasi Absensi Karyawan
// ---------------------------------------------------------------------------
function buildDispensasiAbsensiPdf(
  request: Extract<SubmissionRequest, { category: 'lupa-absen' | 'dispensasi-karyawan' }>,
  companyName: string,
  subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName: fallbackSupervisorName?.trim() || undefined,
  });
}

// ---------------------------------------------------------------------------
// 8. PMPI-HRD-FRM-01-008 — Surat Perintah Tugas Luar / Lembur
// ---------------------------------------------------------------------------
function buildSuratPerintahPdf(
  request: Extract<SubmissionRequest, { category: 'surat-perintah' }>,
  companyName: string,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('surat-perintah')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  let y = drawOfficialFormHeader(doc, {
    formCode: meta.formCode,
    effectiveDateLabel: meta.effectiveDateLabel,
    title: meta.officialTitle,
    documentNumber: request.documentNumber,
  });

  const { leftX, rightX, contentWidthMm: width } = FORM_A4_LAYOUT;

  // Checkboxes for type of order
  const isTugasLuar = request.details.typeCode === 'PERINTAH_TUGAS_LUAR';
  const isLembur = request.details.typeCode === 'PERINTAH_LEMBUR';
  const isKhusus = request.details.typeCode === 'PERINTAH_KHUSUS';

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Jenis Penugasan :', leftX, y);
  drawVectorCheckbox(doc, leftX + 30, y, isTugasLuar, 3.0);
  doc.setFont(PDF_FONT_FAMILY, isTugasLuar ? 'bold' : 'normal');
  doc.text('Tugas Luar / Dinas', leftX + 34.5, y);

  drawVectorCheckbox(doc, leftX + 67, y, isLembur, 3.0);
  doc.setFont(PDF_FONT_FAMILY, isLembur ? 'bold' : 'normal');
  doc.text('Kerja Lembur (SPL)', leftX + 71.5, y);

  drawVectorCheckbox(doc, leftX + 106, y, isKhusus, 3.0);
  doc.setFont(PDF_FONT_FAMILY, isKhusus ? 'bold' : 'normal');
  doc.text('Penugasan Khusus', leftX + 110.5, y);
  y += 6.5;

  // Main form box
  const boxTop = y;
  let ry = boxTop + 6.5;
  const issuerLabel = [
    formatPersonNameOrDots(request.details.issuerName),
    request.details.issuerTitle?.trim() ? `(${request.details.issuerTitle.trim()})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  ry = drawColonRow(doc, {
    label: 'Pemberi Perintah',
    value: issuerLabel,
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
    valueStyle: request.details.issuerName ? 'bold' : 'normal',
  });

  ry += 1;
  doc.setDrawColor(...PDF_COLORS.border);
  doc.setLineWidth(0.2);
  doc.line(leftX + 3, ry - 2.5, rightX - 3, ry - 2.5);
  ry += 2;

  ry = drawColonRow(doc, {
    label: 'Nama Karyawan',
    value: formatPersonNameOrDots(request.employee.fullName),
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
    valueStyle: request.employee.fullName ? 'bold' : 'normal',
  });
  ry = drawColonRow(doc, {
    label: 'NIK',
    value: request.employee.employeeNumber || '................................',
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
  });
  ry = drawColonRow(doc, {
    label: 'Jabatan / Departemen',
    value:
      [request.employee.position, request.employee.department].filter(Boolean).join(' / ') ||
      '................................',
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
  });

  ry += 1;
  doc.line(leftX + 3, ry - 2.5, rightX - 3, ry - 2.5);
  ry += 2;

  ry = drawColonRow(doc, {
    label: 'Lokasi Penugasan',
    value: request.details.location || '................................',
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
    valueStyle: 'bold',
  });
  ry = drawColonRow(doc, {
    label: 'Tanggal Pelaksanaan',
    value:
      request.details.startDate && request.details.endDate
        ? `${formatUmumDateOrDots(request.details.startDate)}  s/d  ${formatUmumDateOrDots(request.details.endDate)}  (${formatWorkingDaysLabel(request.details.workingDays)})`
        : '................................',
    labelX: leftX + 4,
    colonX: leftX + 40,
    valueX: leftX + 43,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.4,
  });

  if (request.details.startTime || request.details.endTime) {
    ry = drawColonRow(doc, {
      label: 'Jam Penugasan',
      value: `${request.details.startTime || '....'} WIB s/d ${request.details.endTime || '....'} WIB`,
      labelX: leftX + 4,
      colonX: leftX + 40,
      valueX: leftX + 43,
      rightX: rightX - 4,
      y: ry,
      fontSize: 9.4,
    });
  }

  const boxH = ry - boxTop + 2;
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(leftX, boxTop, width, boxH);
  y = boxTop + boxH + 5;

  y = drawLabeledBox(doc, {
    x: leftX,
    y,
    width,
    minHeight: 40,
    title: 'Instruksi / Uraian Tugas yang Diperintahkan',
    content: request.details.reason,
    extraLines: [
      { label: 'Fasilitas / Akomodasi & Transportasi', value: request.details.transportNote ?? '' },
    ],
  });

  y = drawRichParagraph(doc, {
    text: 'Karyawan yang ditugaskan wajib melaksanakan instruksi di atas dengan penuh tanggung jawab serta melaporkan hasil pelaksanaan tugas kepada Pemberi Perintah.',
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 9.2,
    lineHeightMm: 4.3,
    spaceAfterMm: 4,
  });

  drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(PMPI_OFFICIAL_ENTITY.cityName, request.requestDate),
    columns: [
      {
        header: 'Pemberi Tugas,',
        roleTitle: request.details.issuerTitle?.trim() || 'Atasan / Pimpinan',
        signerName: request.details.issuerName,
      },
      {
        header: 'Mengetahui,',
        roleTitle: 'HRGA Manager',
      },
      {
        header: 'Menyetujui,',
        roleTitle: 'Director',
      },
    ],
  });

  const pageCount = drawFormFooter(
    doc,
    `${meta.formCode} (Effective Date : ${meta.effectiveDateLabel})`,
  );
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 9. PMPI-HRD-FRM-01-009 — Form Permohonan Tenaga Kerja (PTK)
// ---------------------------------------------------------------------------
function buildPermohonanTenagaKerjaPdf(
  request: Extract<SubmissionRequest, { category: 'permohonan-tenaga-kerja' }>,
  companyName: string,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('permohonan-tenaga-kerja')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  let y = drawOfficialFormHeader(doc, {
    formCode: meta.formCode,
    effectiveDateLabel: meta.effectiveDateLabel,
    title: meta.officialTitle,
    documentNumber: request.documentNumber,
  });

  const { leftX, rightX, contentWidthMm: width } = FORM_A4_LAYOUT;

  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);

  // Row 1: 3 columns (Tgl Permohonan | Departemen | Bagian)
  const r1H = 12;
  const c1W = 40;
  const c2W = 50;
  doc.rect(leftX, y, width, r1H);
  doc.line(leftX + c1W, y, leftX + c1W, y + r1H);
  doc.line(leftX + c1W + c2W, y, leftX + c1W + c2W, y + r1H);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkMuted);
  doc.text('Tgl. Permohonan', leftX + 2.5, y + 4.0);
  doc.text('Departemen', leftX + c1W + 2.5, y + 4.0);
  doc.text('Bagian / Unit', leftX + c1W + c2W + 2.5, y + 4.0);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(formatUmumDateOrDots(request.requestDate, '-')), leftX + 2.5, y + 9.4);
  doc.text(toPdfSafeText(request.details.targetDepartment || '-'), leftX + c1W + 2.5, y + 9.4);
  doc.text(
    toPdfSafeText(request.details.division || request.employee.department || '-'),
    leftX + c1W + c2W + 2.5,
    y + 9.4,
  );
  y += r1H;

  // Row 2: Alasan Permohonan Tenaga Kerja (header + 2-column split)
  const isReplacement = request.details.typeCode === 'PTK_PENGGANTIAN';
  const isAddition = !isReplacement;
  const reasonWrap = doc.splitTextToSize(
    toPdfSafeText(`Alasan: ${request.details.reason || '-'}`),
    width / 2 - 6,
  ) as string[];
  const r2BodyH = Math.max(24, 15 + reasonWrap.length * 4.0);
  const r2HdrH = 6.2;

  doc.setFillColor(...PDF_COLORS.surfaceHeader);
  doc.rect(leftX, y, width, r2HdrH, 'FD');
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Alasan Permohonan Tenaga Kerja', leftX + 2.5, y + 4.3);
  y += r2HdrH;

  const midX = leftX + width / 2;
  doc.rect(leftX, y, width, r2BodyH);
  doc.line(midX, y, midX, y + r2BodyH);

  // Left: Pengganti karyawan keluar
  drawVectorCheckbox(doc, leftX + 3, y + 5.5, isReplacement, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isReplacement ? 'bold' : 'normal');
  doc.setFontSize(9.0);
  doc.text('Pengganti karyawan keluar', leftX + 8.5, y + 5.5);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(
      `Nama: ${request.details.replacedEmployeeName ? formatContractPersonName(request.details.replacedEmployeeName) : '........................'}`,
    ),
    leftX + 8.5,
    y + 11.5,
  );
  doc.text(
    toPdfSafeText(
      `Tgl. Berhenti: ${request.details.replacedEmployeeResignDate ? formatUmumDateOrDots(request.details.replacedEmployeeResignDate) : '........................'}`,
    ),
    leftX + 8.5,
    y + 16.5,
  );

  // Right: Penambahan karyawan
  drawVectorCheckbox(doc, midX + 3, y + 5.5, isAddition, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isAddition ? 'bold' : 'normal');
  doc.setFontSize(9.0);
  doc.text('Penambahan karyawan / Formasi Baru', midX + 8.5, y + 5.5);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(
      `Jml TK saat ini: ${request.details.currentHeadcount || '....'}   |   Jml Shift: ${request.details.shiftCount || '....'}`,
    ),
    midX + 8.5,
    y + 11.2,
  );
  reasonWrap.slice(0, 4).forEach((line, idx) => {
    doc.text(line, midX + 8.5, y + 16.0 + idx * 4.0);
  });
  y += r2BodyH;

  // Row 3: MPP (Man Power Planning)
  const mppH = 10;
  const isMppYes = request.details.isMpp !== false;
  doc.rect(leftX, y, width, mppH);
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.4);
  doc.text('MPP (Man Power Planning) :', leftX + 2.2, y + 6.3);
  drawVectorCheckbox(doc, leftX + 44, y + 6.3, isMppYes, 3.0);
  doc.setFont(PDF_FONT_FAMILY, isMppYes ? 'bold' : 'normal');
  doc.text('Ya', leftX + 48.5, y + 6.3);

  drawVectorCheckbox(doc, leftX + 58, y + 6.3, !isMppYes, 3.0);
  doc.setFont(PDF_FONT_FAMILY, !isMppYes ? 'bold' : 'normal');
  const mppNoteText =
    !isMppYes && request.details.mppNote
      ? `Tidak, jelaskan: ${request.details.mppNote}`
      : 'Tidak, jelaskan: ............................';
  const mppMaxW = rightX - (leftX + 62.5) - 2.0;
  const mppFirstLine = (
    doc.splitTextToSize(toPdfSafeText(mppNoteText), mppMaxW) as string[]
  )[0] ?? '';
  doc.text(mppFirstLine, leftX + 62.5, y + 6.3);
  y += mppH;

  // Row 4: Posisi, Grade, Tgl Dibutuhkan | Lokasi, Jumlah Kebutuhan
  const r4H = 22;
  doc.rect(leftX, y, width, r4H);
  doc.line(midX, y, midX, y + r4H);

  let l4y = y + 5.5;
  l4y = drawColonRow(doc, {
    label: 'Posisi*',
    value: request.details.requestedPosition || '-',
    labelX: leftX + 2.2,
    colonX: leftX + 29,
    valueX: leftX + 31.5,
    rightX: midX - 1.5,
    y: l4y,
    fontSize: 8.3,
    lineHeightMm: 3.8,
    valueStyle: 'bold',
  });
  l4y = drawColonRow(doc, {
    label: 'Grade',
    value: request.details.grade || '-',
    labelX: leftX + 2.2,
    colonX: leftX + 29,
    valueX: leftX + 31.5,
    rightX: midX - 1.5,
    y: l4y,
    fontSize: 8.3,
    lineHeightMm: 3.8,
  });
  drawColonRow(doc, {
    label: 'Tgl. Dibutuhkan**',
    value: formatUmumDateOrDots(request.details.targetJoinDate, '-'),
    labelX: leftX + 2.2,
    colonX: leftX + 29,
    valueX: leftX + 31.5,
    rightX: midX - 1.5,
    y: l4y,
    fontSize: 8.3,
    lineHeightMm: 3.8,
  });

  let r4y = y + 5.5;
  r4y = drawColonRow(doc, {
    label: 'Lokasi',
    value: request.details.workLocation || 'Jakarta / Sesuai Penempatan',
    labelX: midX + 2.2,
    colonX: midX + 27,
    valueX: midX + 29.5,
    rightX: rightX - 1.5,
    y: r4y,
    fontSize: 8.3,
    lineHeightMm: 3.8,
  });
  drawColonRow(doc, {
    label: 'Jml Kebutuhan',
    value: `${request.details.headcount || 1} orang`,
    labelX: midX + 2.2,
    colonX: midX + 27,
    valueX: midX + 29.5,
    rightX: rightX - 1.5,
    y: r4y,
    fontSize: 8.3,
    lineHeightMm: 3.8,
    valueStyle: 'bold',
  });
  y += r4H;

  // Row 5: Hubungan kerja checkboxes
  const empTypeH = 10;
  doc.rect(leftX, y, width, empTypeH);
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.4);
  doc.text('Hubungan kerja :', leftX + 2.2, y + 6.3);
  const effectiveEmpType =
    request.details.employmentType ||
    (request.details.typeCode === 'PTK_KONTRAK_PROYEK' ? 'KONTRAK' : undefined);

  PTK_EMPLOYMENT_TYPE_OPTIONS.forEach((opt, idx) => {
    const cx = leftX + 30 + idx * 27;
    const isChecked = effectiveEmpType === opt.code;
    drawVectorCheckbox(doc, cx, y + 6.3, isChecked, 3.0);
    doc.setFont(PDF_FONT_FAMILY, isChecked ? 'bold' : 'normal');
    doc.text(opt.label, cx + 4.4, y + 6.3);
  });
  y += empTypeH;

  // Row 6: Informasi Lainnya
  const infoHdrH = 6.2;
  doc.setFillColor(...PDF_COLORS.surfaceHeader);
  doc.rect(leftX, y, width, infoHdrH, 'FD');
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.text('Informasi Lainnya (Kualifikasi)', leftX + 2.5, y + 4.3);
  y += infoHdrH;

  const infoBoxTop = y;
  let iy = infoBoxTop + 5.5;
  iy = drawColonRow(doc, {
    label: 'Pendidikan',
    value: request.details.education || '-',
    labelX: leftX + 2.5,
    colonX: leftX + 34,
    valueX: leftX + 37,
    rightX: rightX - 3,
    y: iy,
    fontSize: 8.6,
    lineHeightMm: 4.0,
  });
  iy = drawColonRow(doc, {
    label: 'Pengalaman Kerja',
    value: request.details.experience || '-',
    labelX: leftX + 2.5,
    colonX: leftX + 34,
    valueX: leftX + 37,
    rightX: rightX - 3,
    y: iy,
    fontSize: 8.6,
    lineHeightMm: 4.0,
  });
  iy = drawColonRow(doc, {
    label: 'Spesifikasi Jabatan',
    value: request.details.qualifications || '-',
    labelX: leftX + 2.5,
    colonX: leftX + 34,
    valueX: leftX + 37,
    rightX: rightX - 3,
    y: iy,
    fontSize: 8.6,
    lineHeightMm: 4.0,
  });
  iy = drawColonRow(doc, {
    label: 'Skill / Keahlian',
    value: request.details.skills || '-',
    labelX: leftX + 2.5,
    colonX: leftX + 34,
    valueX: leftX + 37,
    rightX: rightX - 3,
    y: iy,
    fontSize: 8.6,
    lineHeightMm: 4.0,
  });

  const infoBoxH = Math.max(24, iy - infoBoxTop + 2);
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.rect(leftX, infoBoxTop, width, infoBoxH);
  y = infoBoxTop + infoBoxH + 3.5;

  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  const ptkFootnoteLines = doc.splitTextToSize(
    '* Posisi sesuai struktur organisasi   |   ** Waktu pemenuhan mengikuti SLA proses rekrutmen HRGA',
    width,
  ) as string[];
  ptkFootnoteLines.forEach((line) => {
    doc.text(line, leftX, y);
    y += 3.5;
  });
  y += 2.5;

  drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    columns: [
      {
        header: 'Pemohon,',
        roleTitle: request.employee.position || 'Kepala Unit',
        signerName: request.employee.fullName,
      },
      {
        header: 'Memeriksa,',
        roleTitle: 'HRGA Manager',
      },
      {
        header: 'Menyetujui,',
        roleTitle: 'Director',
      },
    ],
  });

  const pageCount = drawFormFooter(
    doc,
    `${meta.formCode}  Effective Date: ${meta.effectiveDateLabel}`,
  );
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 10. PMPI-HRD-FRM-01-010 — Form Pengajuan Rotasi / Mutasi / Demosi
// ---------------------------------------------------------------------------
function buildMutasiDemosiPdf(
  request: Extract<SubmissionRequest, { category: 'mutasi-demosi' }>,
  companyName: string,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('mutasi-demosi')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  const { leftX, rightX, centerX, contentWidthMm: width } = FORM_A4_LAYOUT;

  // Custom header matching PMPI-HRD-FRM-01-010 (code top-left, logo top-right, underlined title)
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(meta.formCode, leftX, 14);
  const logoW = 44;
  const logoH = logoW / (640 / 136);
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', rightX - logoW, 9.5, logoW, logoH);

  let y = 24;
  drawRichCenteredLine(doc, {
    text: `**__${meta.officialTitle}__**`,
    centerX,
    y,
    fontSize: 11.4,
  });
  y += 9;

  // Recipient block
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Kepada Yth,', leftX, y);
  y += 4.5;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.text(`Bagian HRGA ${PMPI_OFFICIAL_ENTITY.companyNameFull}`, leftX, y);
  y += 4.5;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.text('Di Tempat', leftX, y);
  y += 7;

  // Checkboxes: Karyawan PMPI vs Alih Daya, and Mutasi/Promosi/Demosi
  const isInternal = (request.details.employeeCategory ?? 'INTERNAL') === 'INTERNAL';
  drawVectorCheckbox(doc, leftX, y, isInternal, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isInternal ? 'bold' : 'normal');
  doc.text('Karyawan PMPI', leftX + 5.5, y);

  drawVectorCheckbox(doc, leftX + 46, y, !isInternal, 3.2);
  doc.setFont(PDF_FONT_FAMILY, !isInternal ? 'bold' : 'normal');
  doc.text('Karyawan Alih Daya', leftX + 51.5, y);
  y += 6.0;

  const isMutasi = request.details.typeCode === 'PENGAJUAN_MUTASI';
  const isPromosi = request.details.typeCode === 'PENGAJUAN_PROMOSI';
  const isDemosi = request.details.typeCode === 'PENGAJUAN_DEMOSI';

  drawVectorCheckbox(doc, leftX, y, isMutasi, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isMutasi ? 'bold' : 'normal');
  doc.text('Rotasi / Mutasi', leftX + 5.5, y);

  drawVectorCheckbox(doc, leftX + 46, y, isPromosi, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isPromosi ? 'bold' : 'normal');
  doc.text('Promosi', leftX + 51.5, y);

  drawVectorCheckbox(doc, leftX + 80, y, isDemosi, 3.2);
  doc.setFont(PDF_FONT_FAMILY, isDemosi ? 'bold' : 'normal');
  doc.text('Demosi', leftX + 85.5, y);
  y += 7.0;

  y = drawRichParagraph(doc, {
    text: 'Sesuai hasil pengamatan kami mengenai kinerja dan kebutuhan perusahaan maka kami mengajukan :',
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 9.4,
    lineHeightMm: 4.3,
    spaceAfterMm: 2,
  });

  const nameRowStartY = y;
  const leftNameEndY = drawColonRow(doc, {
    label: 'Nama',
    value: formatPersonNameOrDots(request.employee.fullName),
    labelX: leftX,
    colonX: leftX + 16,
    valueX: leftX + 19,
    rightX: leftX + 82,
    y: nameRowStartY,
    fontSize: 9.4,
    valueStyle: request.employee.fullName ? 'bold' : 'normal',
  });
  const rightIdEndY = drawColonRow(doc, {
    label: 'NIK',
    value: request.employee.employeeNumber || '....................',
    labelX: leftX + 86,
    colonX: leftX + 95,
    valueX: leftX + 98,
    rightX,
    y: nameRowStartY,
    fontSize: 9.4,
    valueStyle: 'bold',
  });
  y = Math.max(leftNameEndY, rightIdEndY) + 2;

  // 3-Column Comparison Table: Keterangan | Saat Ini | Usulan
  const col1W = 36;
  const col2W = (width - col1W) / 2;
  const x1 = leftX;
  const x2 = x1 + col1W;
  const x3 = x2 + col2W;

  const hdrH = 7.5;
  doc.setFillColor(...PDF_COLORS.surfaceHeader);
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(x1, y, width, hdrH, 'FD');
  doc.line(x2, y, x2, y + hdrH);
  doc.line(x3, y, x3, y + hdrH);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(9.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Keterangan', x1 + 3, y + 5.1);
  doc.text('Saat Ini', x2 + col2W / 2, y + 5.1, { align: 'center' });
  doc.text('Usulan', x3 + col2W / 2, y + 5.1, { align: 'center' });
  y += hdrH;

  const compRows: Array<{ label: string; current: string; proposed: string; span?: boolean }> = [
    {
      label: 'Site / Lokasi',
      current: request.details.currentSite || '-',
      proposed: request.details.newSite || '-',
    },
    {
      label: 'Departemen',
      current: request.employee.department || '-',
      proposed: request.details.newDepartment || '-',
    },
    {
      label: 'Sub Departemen',
      current: request.details.currentSubDepartment || '-',
      proposed: request.details.newSubDepartment || '-',
    },
    {
      label: 'Posisi / Jabatan',
      current: request.employee.position || '-',
      proposed: request.details.newPosition || '-',
    },
    {
      label: 'Grade',
      current: request.details.currentGrade || '-',
      proposed: request.details.newGrade || '-',
    },
    {
      label: 'Status',
      current: request.details.currentStatus || '-',
      proposed: request.details.newStatus || '-',
    },
    {
      label: 'Alasan',
      current: request.details.reason || '-',
      proposed: '',
      span: true,
    },
    {
      label: 'Hasil Evaluasi',
      current: request.details.evaluationResult || '-',
      proposed: '',
      span: true,
    },
  ];

  for (const row of compRows) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.0);
    if (row.span) {
      const lines = doc.splitTextToSize(toPdfSafeText(row.current), col2W * 2 - 6) as string[];
      const rh = Math.max(12, lines.length * 4.2 + 4.5);
      doc.setDrawColor(...PDF_COLORS.borderStrong);
      doc.rect(x1, y, width, rh);
      doc.line(x2, y, x2, y + rh);

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.text(row.label, x1 + 3, y + 5.2);
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      lines.forEach((ln, idx) => {
        doc.text(ln, x2 + 3, y + 5.2 + idx * 4.2);
      });
      y += rh;
    } else {
      const leftLines = doc.splitTextToSize(toPdfSafeText(row.current), col2W - 6) as string[];
      const rightLines = doc.splitTextToSize(toPdfSafeText(row.proposed), col2W - 6) as string[];
      const rh = Math.max(8, Math.max(leftLines.length, rightLines.length) * 4.2 + 3.8);
      doc.setDrawColor(...PDF_COLORS.borderStrong);
      doc.rect(x1, y, width, rh);
      doc.line(x2, y, x2, y + rh);
      doc.line(x3, y, x3, y + rh);

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.text(row.label, x1 + 3, y + 5.2);
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      leftLines.forEach((ln, idx) => doc.text(ln, x2 + 3, y + 5.2 + idx * 4.2));
      doc.setFont(PDF_FONT_FAMILY, row.proposed !== '-' ? 'bold' : 'normal');
      rightLines.forEach((ln, idx) => doc.text(ln, x3 + 3, y + 5.2 + idx * 4.2));
      y += rh;
    }
  }

  y += 5;
  y = drawColonRow(doc, {
    label: 'Keputusan',
    value: `Efektif per tanggal ${formatUmumDateOrDots(request.details.effectiveDate)}`,
    labelX: leftX,
    colonX: leftX + 24,
    valueX: leftX + 27,
    rightX,
    y,
    fontSize: 9.6,
    valueStyle: 'bold',
  });

  y += 3;
  drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(PMPI_OFFICIAL_ENTITY.cityName, request.requestDate),
    columns: [
      { header: 'Pemohon,', roleTitle: 'Atasan / Unit' },
      { header: 'Mengetahui,', roleTitle: 'HRGA Manager' },
      { header: 'Disetujui,', roleTitle: 'Director' },
    ],
  });

  const pageCount = drawFormFooter(doc, 'Internal Use Only', `1 of ${doc.getNumberOfPages()}`);
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 11. PMPI-HRD-FRM-01-011 — Permintaan Surat Peringatan
// ---------------------------------------------------------------------------
function buildSuratPeringatanPdf(
  request: Extract<SubmissionRequest, { category: 'surat-peringatan' }>,
  companyName: string,
  fallbackSupervisorName?: string | null,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('surat-peringatan')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  let y = drawOfficialFormHeader(doc, {
    formCode: meta.formCode,
    effectiveDateLabel: meta.effectiveDateLabel,
    title: meta.officialTitle,
    documentNumber: request.documentNumber,
  });

  const { leftX, rightX, contentWidthMm: width } = FORM_A4_LAYOUT;

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Kepada Yth,', leftX, y);
  y += 4.8;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.text('Departemen HRGA', leftX, y);
  y += 4.8;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.text('Di Tempat', leftX, y);
  y += 8;

  doc.text('Sehubungan dengan kesalahan / pelanggaran yang dilakukan oleh :', leftX, y);
  y += 6.5;

  const frameTop = y;
  let ry = frameTop + 6.5;
  ry = drawColonRow(doc, {
    label: 'NAMA',
    value: formatPersonNameOrDots(request.employee.fullName),
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.5,
    valueStyle: request.employee.fullName ? 'bold' : 'normal',
  });
  ry = drawColonRow(doc, {
    label: 'NIK',
    value: request.employee.employeeNumber || '................................',
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.5,
  });
  ry = drawColonRow(doc, {
    label: 'BAGIAN / DEPT.',
    value:
      [request.employee.position, request.employee.department].filter(Boolean).join(' / ') ||
      '................................',
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.5,
  });
  ry = drawColonRow(doc, {
    label: 'TANGGAL KEJADIAN',
    value: formatUmumDateOrDots(request.details.incidentDate),
    labelX: leftX + 4,
    colonX: leftX + 39,
    valueX: leftX + 42,
    rightX: rightX - 4,
    y: ry,
    fontSize: 9.5,
    valueStyle: 'bold',
  });

  if (request.details.effectiveDate) {
    ry = drawColonRow(doc, {
      label: 'TANGGAL EFEKTIF SP',
      value: formatUmumDateOrDots(request.details.effectiveDate),
      labelX: leftX + 4,
      colonX: leftX + 39,
      valueX: leftX + 42,
      rightX: rightX - 4,
      y: ry,
      fontSize: 9.5,
    });
  }

  const frameH = ry - frameTop + 2;
  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(leftX, frameTop, width, frameH);
  y = frameTop + frameH + 5;

  y = drawLabeledBox(doc, {
    x: leftX,
    y,
    width,
    minHeight: 42,
    title: 'KRONOLOGIS PELANGGARAN',
    content: request.details.reason,
    extraLines: [
      {
        label: 'Tindak lanjut / pembinaan yang diharapkan',
        value: request.details.correctiveAction ?? '',
      },
    ],
  });

  // Action line: diberi peringatan ke-
  const spLevel = resolveSpLevelNumber(request.details.typeCode);
  y = drawRichParagraph(doc, {
    text: `Maka mohon kepada yang bersangkutan diberi **Surat Peringatan ke- ${spLevel}** :`,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 9.6,
    lineHeightMm: 4.5,
    spaceAfterMm: 3,
  });

  const spOptions = [
    { code: 'SP_1', label: 'Surat Peringatan ke-1 (SP 1)' },
    { code: 'SP_2', label: 'Surat Peringatan ke-2 (SP 2)' },
    { code: 'SP_3', label: 'Surat Peringatan ke-3 (SP 3)' },
  ];
  spOptions.forEach((opt, idx) => {
    const cx = leftX + 1 + idx * 46.5;
    const isChecked = request.details.typeCode === opt.code;
    drawVectorCheckbox(doc, cx, y, isChecked, 3.0);
    doc.setFont(PDF_FONT_FAMILY, isChecked ? 'bold' : 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(opt.label, cx + 4.3, y);
  });
  y += 7;

  const mustSummon = Boolean(request.details.summonToHrga);
  if (mustSummon) {
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(9.6);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Pemanggilan Menghadap HRGA di Kantor :', leftX, y);
    y += 5.0;

    drawVectorCheckbox(doc, leftX + 4, y, true, 3.2);
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Wajib menghadap / dipanggil ke kantor bertemu HRGA', leftX + 9.2, y);
    y += 4.8;

    const deadlineText = resolveHrgaSummonDeadlineText(
      request.details.summonScheduleNote,
    );
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.0);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    const scheduleLines = doc.splitTextToSize(
      toPdfSafeText(`Waktu / Jadwal Menghadap : ${deadlineText}`),
      width - 6,
    ) as string[];
    for (const line of scheduleLines) {
      doc.text(line, leftX + 4, y);
      y += 4.2;
    }
    y += 2;
  }

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Atas permintaan dan kerja samanya diucapkan terima kasih.', leftX, y);
  y += 7;

  drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(PMPI_OFFICIAL_ENTITY.cityName, request.requestDate),
    columns: [
      {
        header: 'Dibuat oleh,',
        roleTitle: 'Atasan',
        signerName:
          request.details.requesterName?.trim() ||
          fallbackSupervisorName?.trim() ||
          undefined,
      },
      {
        header: 'Diverifikasi & Disetujui oleh,',
        roleTitle: 'Dept. Head',
      },
      {
        header: 'Mengetahui,',
        roleTitle: 'HRGA Manager',
      },
    ],
  });

  const pageCount = drawFormFooter(
    doc,
    `${meta.formCode}  Effective Date: ${meta.effectiveDateLabel}`,
  );
  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount,
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// Dispatcher for all 11 Dokumen Umum categories
// ---------------------------------------------------------------------------
export function buildUmumSubmissionPdf(
  payload: SubmissionDocumentPdfPayload,
): GeneratedHrgaPdfResult | null {
  const { request, companyName, subtypeLabel, supervisorName } = payload;
  const fallbackSupervisorName = supervisorName?.trim() || undefined;

  switch (request.category) {
    case 'permohonan-cuti':
      return buildPermohonanCutiPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'izin-masuk-terlambat':
      return buildIzinMasukTerlambatPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'izin-keluar':
      return buildIzinKeluarPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'izin-sakit':
      return buildIzinSakitPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'izin-tidak-masuk-kerja':
      return buildIzinTidakMasukKerjaPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'pengajuan-tali-asih':
      return buildPengajuanTaliAsihPdf(request, companyName);
    case 'lupa-absen':
    case 'dispensasi-karyawan':
      return buildDispensasiAbsensiPdf(
        request,
        companyName,
        subtypeLabel,
        payload.employeeRecord,
        fallbackSupervisorName,
      );
    case 'surat-perintah':
      return buildSuratPerintahPdf(request, companyName);
    case 'permohonan-tenaga-kerja':
      return buildPermohonanTenagaKerjaPdf(request, companyName);
    case 'mutasi-demosi':
      return buildMutasiDemosiPdf(request, companyName);
    case 'surat-peringatan':
      return buildSuratPeringatanPdf(request, companyName, fallbackSupervisorName);
    default:
      return null;
  }
}
