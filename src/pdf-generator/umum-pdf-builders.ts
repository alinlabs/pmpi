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
  formatLeaveExecutionDateText,
  formatNominalTaliAsih,
  formatPersonNameOrDots,
  formatUmumCityDateLine,
  formatUmumDateOrDots,
  getOfficialUmumFormMeta,
  PTK_EMPLOYMENT_TYPE_OPTIONS,
  resolveIzinSakitApprovalMode,
  resolveIzinSakitFlags,
  resolveEffectiveLeaveDates,
  resolveSpLevelNumber,
  resolveTaliAsihCheckedAttachments,
  TALI_ASIH_ATTACHMENT_OPTIONS,
} from '../features/documents/umum-form-helpers';
import {
  calculateLeavePaidUnpaidSplit,
  findPaidLeaveReasonById,
  formatLeaveAbsenceCodeLabel,
} from '../features/leave-requests/leave-policy-catalog';
import { filterWorkingDates } from '../features/leave-requests/leave-day-calculator';
import {
  PMPI_OFFICIAL_ENTITY,
  resolveDocumentIssueCity,
} from '../features/documents/hrga-legal-helpers';
import {
  resolveCityDateAlignment,
  resolveCombinedSignatureColumns,
  resolveDefaultSupervisorPosition,
  resolveDispensasiApprover,
  resolveHrgaSpvSigner,
  type SignatureCityDateAlignment,
} from '../features/documents/document-signature-config';
import { resolveEffectiveTembusanLines } from '../features/documents/document-tembusan';
import { resolveHrgaSummonDeadlineText } from '../features/documents/hrga-summon-helpers';
import {
  buildDispensasiDetailTable,
  detectImageDataUrlFormat,
  fitSignatureDimensions,
  isSafeSignatureDataUrl,
  resolveDispensasiTypeHeading,
} from '../features/documents/employee-signature-store';
import {
  computeAttachmentCropAndFit,
  isSafeAttachmentImageDataUrl,
} from '../features/documents/dispensasi-attachment-helpers';
import { formatWorkingDaysLabel } from '../lib/formatters';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  PDF_HEADER_TITLE_GAP_MM,
  drawConfiguredFooterRule,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
} from './pdf-chrome-options';
import type { GeneratedHrgaPdfResult } from './hrga-pdf-builders';
import {
  chunkSignatureRows,
  createA4PdfDoc,
  drawRichCenteredLine,
  drawRichParagraph,
  ensurePdfPageSpace,
  FORM_A4_LAYOUT,
  OFFICIAL_DOC_BOTTOM_LIMIT_MM,
  OFFICIAL_DOC_MARGIN_TOP_MM,
  PDF_COLORS,
  resolveBorderlessSignatureColumnGeometry,
  SIGNATURE_LINE_GAP_MM,
  SIGNATURE_RULE_GAP_MM,
  SIGNATURE_VISUAL_MAX_HEIGHT_MM,
  toPdfSafeText,
} from './pdf-layout';
import {
  buildBatchPdfFilename,
  buildSubmissionPdfFilename,
} from './pdf-filename';
import { drawDocumentTembusanPdf } from './tembusan-pdf-helper';
import type { SubmissionDocumentPdfPayload } from './types';

function makePdfFilename(request: SubmissionRequest): string {
  return buildSubmissionPdfFilename({ request });
}

function drawAlignedSignatureImageInSlot(
  doc: jsPDF,
  params: {
    dataUrl?: string | null;
    naturalWidth?: number;
    naturalHeight?: number;
    anchorX: number;
    align: SignatureCityDateAlignment;
    slotTopY: number;
    slotBottomY: number;
    maxWidthMm: number;
    minBoundX: number;
    maxBoundX: number;
  },
): boolean {
  const cleanUrl = params.dataUrl?.trim() ?? '';
  if (!cleanUrl || !isSafeSignatureDataUrl(cleanUrl)) {
    return false;
  }
  const slotHeight = Math.max(8, params.slotBottomY - params.slotTopY);
  const availWidth = Math.min(
    params.maxWidthMm,
    Math.max(12, params.maxBoundX - params.minBoundX),
  );
  const fitted = fitSignatureDimensions(
    params.naturalWidth ?? 0,
    params.naturalHeight ?? 0,
    availWidth,
    slotHeight,
  );
  const rawImgX =
    params.align === 'left'
      ? params.anchorX
      : params.align === 'right'
        ? params.anchorX - fitted.width
        : params.anchorX - fitted.width / 2;
  const imgX = Math.max(
    params.minBoundX,
    Math.min(params.maxBoundX - fitted.width, rawImgX),
  );
  const imgY = params.slotTopY + (slotHeight - fitted.height) / 2;
  const imgFmt = detectImageDataUrlFormat(cleanUrl);
  try {
    doc.addImage(
      cleanUrl,
      imgFmt,
      imgX,
      imgY,
      fitted.width,
      fitted.height,
      undefined,
      'FAST',
    );
    return true;
  } catch {
    return false;
  }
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
  const chrome = getActivePdfChromeOptions();
  const { leftX, rightX, centerX, contentWidthMm } = FORM_A4_LAYOUT;
  const logoW = 44;
  const logoH = logoW / (640 / 136); // ~9.35mm

  if (chrome.showHeaderKop) {
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', leftX, 10, logoW, logoH);
  }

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
  drawConfiguredHeaderRule(doc, leftX, ruleY, rightX, {
    primaryColor: PDF_COLORS.inkBlack,
    primaryWidth: 0.45,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  let y = ruleY + PDF_HEADER_TITLE_GAP_MM;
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

function buildWidthFittedDots(
  doc: jsPDF,
  widthMm: number,
  fontSize: number,
  style: 'normal' | 'bold' = 'normal',
  fontFamily: string = PDF_FONT_FAMILY,
): string {
  doc.setFont(fontFamily, style);
  doc.setFontSize(fontSize);
  const targetWidth = Math.max(10, widthMm - 0.5);
  let dots = '';
  while (doc.getTextWidth(`${dots}.`) <= targetWidth) {
    dots += '.';
  }
  return dots || '................................';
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
    spaceAfterMm?: number;
    valueStyle?: 'normal' | 'bold';
  },
): number {
  const fontSize = params.fontSize ?? 9.5;
  const lineHeightMm = params.lineHeightMm ?? 4.4;
  const spaceAfterMm = params.spaceAfterMm ?? 1.0;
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

  return params.y + Math.max(1, lines.length) * lineHeightMm + spaceAfterMm;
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
    alignment?: SignatureCityDateAlignment;
  },
): number {
  const count = Math.max(1, params.columns.length);
  if (count === 2) {
    return drawPlainSignatureColumns(doc, {
      x: params.x,
      y: params.y,
      width: params.width,
      columns: params.columns,
      gapHeightMm: Math.max(params.boxHeight ? params.boxHeight - 7 : 0, SIGNATURE_LINE_GAP_MM),
      cityDateText: params.cityDateText,
      alignment: params.alignment,
    });
  }

  let y = params.y;
  const alignment = resolveCityDateAlignment(count, params.alignment);

  if (params.cityDateText) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    const cityDateX =
      alignment === 'left'
        ? params.x
        : alignment === 'center'
          ? params.x + params.width / 2
          : params.x + params.width;
    doc.text(toPdfSafeText(params.cityDateText), cityDateX, y, {
      align: alignment,
    });
    y += 4.2;
  }

  const boxWidth = count === 1 ? params.width / 2 : params.width;
  const boxX =
    count === 1
      ? alignment === 'left'
        ? params.x
        : alignment === 'center'
          ? params.x + (params.width - boxWidth) / 2
          : params.x + params.width - boxWidth
      : params.x;
  const colW = boxWidth / count;
  const hasRoleTitle = params.columns.some((col) => Boolean(col.roleTitle?.trim()));
  const minBoxH = (hasRoleTitle ? 9.2 : 5) + SIGNATURE_LINE_GAP_MM + 4.2;
  const boxH = Math.max(params.boxHeight ?? 0, minBoxH);
  const colPad = 3;

  doc.setDrawColor(...PDF_COLORS.borderStrong);
  doc.setLineWidth(0.28);
  doc.rect(boxX, y, boxWidth, boxH);

  params.columns.forEach((col, idx) => {
    const colX = boxX + idx * colW;
    if (idx > 0) {
      doc.line(colX, y, colX, y + boxH);
    }

    const anchorX =
      alignment === 'left'
        ? colX + colPad
        : alignment === 'center'
          ? colX + colW / 2
          : colX + colW - colPad;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(col.header), anchorX, y + 5, { align: alignment });

    if (col.roleTitle) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.4);
      doc.text(toPdfSafeText(col.roleTitle), anchorX, y + 9.2, { align: alignment });
    }

    const nameY = y + boxH - 4.2;
    const cleanName = col.signerName?.trim()
      ? formatContractPersonName(col.signerName)
      : '';
    doc.setFont(PDF_FONT_FAMILY, cleanName ? 'bold' : 'normal');
    doc.setFontSize(8.8);
    doc.text(
      toPdfSafeText(cleanName ? `( ${cleanName} )` : '( ................................ )'),
      anchorX,
      nameY,
      { align: alignment },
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
    alignment?: SignatureCityDateAlignment;
  },
): number {
  let y = params.y;
  const count = Math.max(1, params.columns.length);
  const alignment = resolveCityDateAlignment(count, params.alignment);

  if (params.cityDateText) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    const cityDateX =
      alignment === 'left'
        ? params.x
        : alignment === 'center'
          ? params.x + params.width / 2
          : params.x + params.width;
    doc.text(toPdfSafeText(params.cityDateText), cityDateX, y, {
      align: alignment,
    });
    y += 5.5;
  }

  const gapH = Math.max(
    params.gapHeightMm ?? SIGNATURE_LINE_GAP_MM,
    SIGNATURE_LINE_GAP_MM,
  );

  if (count === 1) {
    const col = params.columns[0];
    const anchorX =
      alignment === 'left'
        ? params.x
        : alignment === 'center'
          ? params.x + params.width / 2
          : params.x + params.width;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(col.header), anchorX, y, { align: alignment });

    if (col.roleTitle) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.8);
      doc.text(toPdfSafeText(col.roleTitle), anchorX, y + 4.3, { align: alignment });
    }

    const nameY = y + (col.roleTitle ? 4.3 : 0) + gapH;
    const cleanName = col.signerName?.trim()
      ? formatContractPersonName(col.signerName)
      : '';
    doc.setFont(PDF_FONT_FAMILY, cleanName ? 'bold' : 'normal');
    doc.setFontSize(9.2);
    doc.text(
      toPdfSafeText(cleanName ? `( ${cleanName} )` : '( ................................ )'),
      anchorX,
      nameY,
      { align: alignment },
    );

    return nameY + 4;
  }

  const rows = chunkSignatureRows(params.columns);
  let rowY = y;
  let finalBottomY = rowY;

  rows.forEach((rowColumns, rowIdx) => {
    if (rowIdx > 0) {
      rowY = finalBottomY + 8;
    }
    const rowCount = Math.max(1, rowColumns.length);
    const colGeoms = rowColumns.map((_, idx) =>
      resolveBorderlessSignatureColumnGeometry({
        leftX: params.x,
        rightX: params.x + params.width,
        colCount: rowCount,
        colIndex: idx,
        alignment,
        wrapInsetMm: rowCount === 1 ? 0 : 4,
      }),
    );

    const measuredCols = rowColumns.map((col, idx) => {
      const maxCellTextW = colGeoms[idx].maxTextWidthMm;
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.2);
      const headerLines = doc.splitTextToSize(
        toPdfSafeText(col.header),
        maxCellTextW,
      ) as string[];

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.8);
      const roleLines = col.roleTitle?.trim()
        ? (doc.splitTextToSize(toPdfSafeText(col.roleTitle.trim()), maxCellTextW) as string[])
        : [];

      const cleanName = col.signerName?.trim()
        ? formatContractPersonName(col.signerName)
        : '';
      const nameText = toPdfSafeText(
        cleanName ? `( ${cleanName} )` : '( ................................ )',
      );
      doc.setFont(PDF_FONT_FAMILY, cleanName ? 'bold' : 'normal');
      doc.setFontSize(9.2);
      const nameLines = doc.splitTextToSize(nameText, maxCellTextW) as string[];

      return {
        col,
        cleanName,
        headerLines,
        roleLines,
        nameLines,
      };
    });

    const lastHeaderBaselineY = Math.max(
      rowY,
      ...measuredCols.map((item) =>
        item.roleLines.length > 0
          ? rowY + item.headerLines.length * 4.3 + (item.roleLines.length - 1) * 4.0
          : rowY + Math.max(0, item.headerLines.length - 1) * 4.3,
      ),
    );
    const nameY = lastHeaderBaselineY + gapH;
    const maxNameLines = Math.max(1, ...measuredCols.map((item) => item.nameLines.length));

    measuredCols.forEach((item, idx) => {
      const anchorX = colGeoms[idx].anchorX;
      let curY = rowY;

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(9.2);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      item.headerLines.forEach((line) => {
        doc.text(line, anchorX, curY, { align: alignment });
        curY += 4.3;
      });

      if (item.roleLines.length > 0) {
        doc.setFont(PDF_FONT_FAMILY, 'bold');
        doc.setFontSize(8.8);
        item.roleLines.forEach((line) => {
          doc.text(line, anchorX, curY, { align: alignment });
          curY += 4.0;
        });
      }

      doc.setFont(PDF_FONT_FAMILY, item.cleanName ? 'bold' : 'normal');
      doc.setFontSize(9.2);
      item.nameLines.forEach((line, nIdx) => {
        doc.text(line, anchorX, nameY + nIdx * 4.1, { align: alignment });
      });
    });

    finalBottomY = nameY + (maxNameLines - 1) * 4.1 + 4;
  });

  return finalBottomY;
}

function drawFormFooter(doc: jsPDF, formCode: string, rightText?: string): number {
  const chrome = getActivePdfChromeOptions();
  const { leftX, rightX, footerYMm } = FORM_A4_LAYOUT;
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    drawConfiguredFooterRule(doc, leftX, footerYMm - 3.5, rightX, PDF_COLORS.border, 0.25);
    if (chrome.showFooter) {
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
  supervisorPosition?: string | null;
  izinSakitFlags?: { hasDoctorNote: boolean; isInpatient: boolean };
}): GeneratedHrgaPdfResult {
  const {
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName,
    supervisorPosition,
    izinSakitFlags,
  } = params;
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

  const isDispensasi =
    request.category === 'dispensasi-karyawan' || request.category === 'lupa-absen';
  const dispensasiLineHeight = 6.0; // Spasi 1.5 untuk font Cambria 10pt

  y += 2;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(prose.introLine), leftX, y);
  y += isDispensasi ? dispensasiLineHeight : 6.5;

  prose.identityRows.forEach((row, idx) => {
    const isLastIdentity = idx === prose.identityRows.length - 1;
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
      spaceAfterMm: isDispensasi && isLastIdentity ? 1.5 : 1.0,
      valueStyle: row.bold ? 'bold' : 'normal',
    });
  });

  y += isDispensasi ? 0 : 4.5;
  y = drawRichParagraph(doc, {
    text: prose.applicationParagraph,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 10,
    lineHeightMm: isDispensasi ? dispensasiLineHeight : 4.8,
    align: 'justify',
    spaceAfterMm: isDispensasi ? dispensasiLineHeight : 4.5,
    justifyMaxSlackRatio: isDispensasi ? 0.45 : 0.42,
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
  const resolvedReasonValue = /^\.+$/.test(prose.reasonValue.trim())
    ? buildWidthFittedDots(doc, rightX - detailValueX, 10, 'normal')
    : prose.reasonValue;

  y = drawColonRow(doc, {
    label: prose.reasonLabel,
    value: resolvedReasonValue,
    labelX: leftX,
    colonX: detailColonX,
    valueX: detailValueX,
    rightX,
    y,
    fontSize: 10,
    lineHeightMm: isDispensasi ? dispensasiLineHeight : 4.7,
    spaceAfterMm: isDispensasi ? 0 : 1.0,
  });

  if (prose.extraDetails.length > 0) {
    y += isDispensasi ? 0 : 1.5;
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
        lineHeightMm: isDispensasi ? dispensasiLineHeight : 4.4,
        spaceAfterMm: isDispensasi ? 0 : 1.0,
      });
    }
  }

  y += isDispensasi ? dispensasiLineHeight : 4.5;
  y = drawRichParagraph(doc, {
    text: prose.closingParagraph,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: 10,
    lineHeightMm: isDispensasi ? dispensasiLineHeight : 4.8,
    align: 'justify',
    spaceAfterMm: isDispensasi ? 7.5 : 8.5,
    justifyMaxSlackRatio: isDispensasi ? 0.45 : 0.42,
  });

  const isManualDispensasi =
    request.category === 'dispensasi-karyawan' &&
    request.details.typeCode === 'DISPENSASI_MANUAL';

  const resolvedSupervisorTitle =
    supervisorPosition?.trim() ||
    employeeRecord?.directSupervisorPosition?.trim() ||
    resolveDefaultSupervisorPosition(request.employee.position);

  const sigLayout = resolveCombinedSignatureColumns({
    category: request.category,
    primaryColumns: [
      {
        key: 'primary',
        header: 'Pemohon,',
        roleTitle:
          request.employee.position?.trim() ||
          (isManualDispensasi ? undefined : 'Karyawan'),
        signerName: request.employee.fullName,
      },
    ],
    signatureConfig: request.signatureConfig,
    approverFallbackName: supervisorName,
    approverFallbackTitle: resolvedSupervisorTitle,
  });

  const effectiveCityDateInput =
    request.category === 'dispensasi-karyawan' && request.details.blankDocumentDate
      ? ''
      : request.requestDate;

  const sigBottomY = drawPlainSignatureColumns(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      effectiveCityDateInput,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const tembusanLines = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: tembusanLines,
    leftX,
    startY: sigBottomY + 14,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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
function fitSingleLineText(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  maxWidthMm: number,
  baseFontSize: number,
  style: 'normal' | 'bold' | 'italic' = 'normal',
  fontFamily: string = PDF_FONT_FAMILY,
): void {
  const safe = toPdfSafeText(text);
  let size = baseFontSize;
  doc.setFont(fontFamily, style);
  doc.setFontSize(size);
  while (size > 6.8 && doc.getTextWidth(safe) > maxWidthMm) {
    size -= 0.25;
    doc.setFontSize(size);
  }
  doc.text(safe, x, y);
}

function buildPermohonanCutiPdf(
  request: Extract<SubmissionRequest, { category: 'permohonan-cuti' }>,
  companyName: string,
  _subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
  fallbackSupervisorPosition?: string | null,
  workWeek?: readonly number[],
  holidays?: readonly string[],
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('permohonan-cuti')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  const boxLeftX = 8;
  const boxRightX = 202;
  const boxW = boxRightX - boxLeftX; // 194mm
  const boxTopY = 18;
  const headerH = 20;
  const col1EndX = 44; // 36mm logo cell
  const splitX = 135; // 91mm title cell | 67mm right panel
  const leftW = splitX - boxLeftX; // 127mm
  const rightW = boxRightX - splitX; // 67mm

  // Resolve values matching PMPI-HRD-FRM-01-001
  const fullNameClean = request.employee.fullName?.trim()
    ? formatContractPersonName(request.employee.fullName)
    : '';
  const nikValue = resolveDispensasiEmployeeId(
    request.employee.employeeNumber,
    employeeRecord,
  );
  const nikDisplay = /^\.+$/.test(nikValue) ? '.......' : nikValue;
  const positionClean = request.employee.position?.trim() || '.......';
  const departmentClean = request.employee.department?.trim() || '.......';

  const typeCode = (request.details.typeCode || '').toUpperCase();
  const isTahunan = typeCode === 'CUTI_TAHUNAN' || typeCode === 'CUTI-TAHUNAN';
  const isPenting = typeCode === 'CUTI_PENTING';
  const isKhusus = typeCode === 'CUTI_KHUSUS';
  const unit = request.details.dayUnit === 'k' ? 'k' : 'hk';

  const effectiveLeaveDates = resolveEffectiveLeaveDates({
    startDate: request.details.startDate,
    endDate: request.details.endDate,
    leaveDates: request.details.leaveDates,
  });

  const isPaidSpecialRequest =
    Boolean(findPaidLeaveReasonById(request.details.absenceCode)) ||
    (!isTahunan && isPenting);

  const activeDayCount =
    isPaidSpecialRequest || unit === 'k'
      ? effectiveLeaveDates.length > 0
        ? effectiveLeaveDates.length
        : typeof request.details.calendarDays === 'number' &&
            Number.isFinite(request.details.calendarDays) &&
            request.details.calendarDays > 0
          ? request.details.calendarDays
          : request.details.workingDays
      : request.details.workingDays;

  const paddedCount =
    typeof activeDayCount === 'number' &&
    Number.isFinite(activeDayCount) &&
    activeDayCount > 0
      ? String(activeDayCount).padStart(2, '0')
      : '';
  const countWord =
    typeof activeDayCount === 'number' &&
    Number.isFinite(activeDayCount) &&
    activeDayCount > 0
      ? toIndonesianDaysWords(activeDayCount)
      : '';

  const requestedDaysNum =
    typeof activeDayCount === 'number' &&
    Number.isFinite(activeDayCount) &&
    activeDayCount > 0
      ? Math.floor(activeDayCount)
      : 0;
  const effectiveUnit = isTahunan ? 'hk' : unit;
  const countedLeaveDates =
    !isPaidSpecialRequest &&
    effectiveUnit === 'hk' &&
    workWeek &&
    workWeek.length > 0
      ? filterWorkingDates(effectiveLeaveDates, workWeek, holidays ?? [])
      : effectiveLeaveDates;
  const splitInputDates =
    countedLeaveDates.length === requestedDaysNum
      ? countedLeaveDates
      : effectiveLeaveDates;
  const leaveSplit = calculateLeavePaidUnpaidSplit({
    typeCode,
    absenceCode: request.details.absenceCode,
    requestedDays: requestedDaysNum,
    leaveRemainingDays: request.details.leaveRemainingDays,
    dates: splitInputDates,
  });
  const isPaidLeaveActive = leaveSplit.isPaidSpecial;
  const dateRangeText = formatLeaveExecutionDateText(
    request.details.startDate,
    request.details.endDate,
    { leaveDates: effectiveLeaveDates },
  );
  const paidDateRangeText =
    leaveSplit.paidDays > 0
      ? leaveSplit.paidDates.length > 0
        ? formatLeaveExecutionDateText(
            leaveSplit.paidDates[0],
            leaveSplit.paidDates[leaveSplit.paidDates.length - 1],
            { leaveDates: leaveSplit.paidDates },
          )
        : leaveSplit.unpaidDays === 0
          ? dateRangeText
          : `sesuai ${leaveSplit.paidDays} hari awal`
      : 'dari tgl. ...............  s/d tgl. ...............';
  const unpaidDateRangeText =
    leaveSplit.unpaidDays > 0
      ? leaveSplit.unpaidDates.length > 0
        ? formatLeaveExecutionDateText(
            leaveSplit.unpaidDates[0],
            leaveSplit.unpaidDates[leaveSplit.unpaidDates.length - 1],
            { leaveDates: leaveSplit.unpaidDates },
          )
        : leaveSplit.paidDays === 0
          ? dateRangeText
          : 'kelebihan hak hari'
      : 'dari tgl. ...............  s/d tgl. ...............';
  const paidPadded =
    leaveSplit.paidDays > 0 ? String(leaveSplit.paidDays).padStart(2, '0') : '';
  const paidWord =
    leaveSplit.paidDays > 0 ? toIndonesianDaysWords(leaveSplit.paidDays) : '';
  const unpaidPadded =
    leaveSplit.unpaidDays > 0 ? String(leaveSplit.unpaidDays).padStart(2, '0') : '';
  const unpaidWord =
    leaveSplit.unpaidDays > 0 ? toIndonesianDaysWords(leaveSplit.unpaidDays) : '';
  void isPenting;
  void isKhusus;
  void paddedCount;
  void countWord;

  const jYear = request.details.leaveEntitlementYear?.trim() || '..';
  const jQuota = request.details.leaveQuotaDays?.trim() || '.........';
  const jTaken = request.details.leaveTakenDays?.trim() || '.........';
  const jRemaining = request.details.leaveRemainingDays?.trim() || '.........';

  const reasonParts: string[] = [];
  if (request.details.absenceCode?.trim()) {
    const codeLabel = formatLeaveAbsenceCodeLabel(request.details.absenceCode);
    if (codeLabel) {
      reasonParts.push(`Kode: ${codeLabel}`);
    }
  }
  if (request.details.reason?.trim()) {
    reasonParts.push(request.details.reason.trim());
  }
  const extraParts: string[] = [];
  if (request.details.contactDuringAbsence?.trim()) {
    extraParts.push(`Kontak: ${request.details.contactDuringAbsence.trim()}`);
  }
  if (request.details.handoverTo?.trim()) {
    extraParts.push(
      `Pengalihan tugas: ${formatContractPersonName(request.details.handoverTo)}`,
    );
  }
  if (request.details.handoverNotes?.trim()) {
    extraParts.push(`Catatan serah terima: ${request.details.handoverNotes.trim()}`);
  }
  const attachmentList = request.details.attachments ?? [];
  if (attachmentList.length > 0) {
    const names = attachmentList.map((att) => att.name).join(', ');
    extraParts.push(`Lampiran: ${attachmentList.length} berkas (${names})`);
  }
  if (request.details.attachmentNote?.trim()) {
    extraParts.push(`Dokumen pendukung: ${request.details.attachmentNote.trim()}`);
  }
  if (extraParts.length > 0) {
    reasonParts.push(extraParts.join(' · '));
  }

  const keterText = reasonParts.join('\n').trim();
  const keterInnerW = rightW - 6;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  const reasonWrappedLines = keterText
    ? (doc.splitTextToSize(toPdfSafeText(keterText), keterInnerW) as string[])
    : [];

  const minDottedLines = 5;
  const effectiveReasonLines = Math.max(minDottedLines, reasonWrappedLines.length);
  const reasonLineStep = 5.3;

  const bodyTopY = boxTopY + headerH; // 38
  const jpayrollDividerY = bodyTopY + 57; // 95 (right side split)
  const keterHeaderH = 6.5;
  const keterTextStartY = jpayrollDividerY + keterHeaderH + 10.5;
  const persetujuanStripH = 5.4;
  const persetujuanBoxH = persetujuanStripH + SIGNATURE_LINE_GAP_MM + 8.5;
  const minFootY = Math.max(bodyTopY + 5.6 + 9 * 4.65 + 3.0, 88);
  const minPersetujuanTopY = minFootY + SIGNATURE_RULE_GAP_MM + 7.5;
  const boxBottomY = Math.max(
    141,
    keterTextStartY + effectiveReasonLines * reasonLineStep + 3,
    minPersetujuanTopY + persetujuanBoxH,
  );
  const totalBoxH = boxBottomY - boxTopY;

  // Outer Frame & Structural Borders
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.32);
  doc.rect(boxLeftX, boxTopY, boxW, totalBoxH);

  // Header dividers
  doc.line(boxLeftX, bodyTopY, boxRightX, bodyTopY);
  doc.line(col1EndX, boxTopY, col1EndX, bodyTopY);
  doc.line(splitX, boxTopY, splitX, boxBottomY);

  // Top-left PMPI Logo
  const logoW = 31;
  const logoH = logoW / (640 / 136);
  doc.addImage(
    PMPI_PKWT_LOGO_DATA_URL,
    'PNG',
    boxLeftX + (col1EndX - boxLeftX - logoW) / 2,
    boxTopY + (headerH - logoH) / 2,
    logoW,
    logoH,
  );

  // Top-center Title
  const titleCenterX = (col1EndX + splitX) / 2;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('FORM', titleCenterX, boxTopY + 6.3, { align: 'center' });
  doc.text('PERMOHONAN CUTI DAN IZIN', titleCenterX, boxTopY + 11.3, {
    align: 'center',
  });
  doc.text('TIDAK MASUK KERJA', titleCenterX, boxTopY + 16.3, { align: 'center' });

  // Top-right Dept./ Bagian
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.8);
  fitSingleLineText(
    doc,
    `Dept./ Bagian : ${departmentClean}`,
    splitX + 2.5,
    boxTopY + 9.2,
    rightW - 5,
    8.8,
  );

  // Left Panel — Rows
  const lx = boxLeftX + 2.8;
  const shortColonX = boxLeftX + 29;
  const shortValX = boxLeftX + 31.2;
  const longColonX = boxLeftX + 49;
  const longValX = boxLeftX + 51.2;
  let ly = bodyTopY + 5.6;
  const rowStep = 4.65;

  const drawLeftRow = (
    label: string,
    value: string,
    colonX: number,
    valX: number,
    boldVal = false,
  ) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(label), lx, ly);
    doc.text(':', colonX, ly);
    fitSingleLineText(
      doc,
      value,
      valX,
      ly,
      splitX - valX - 2.2,
      8.6,
      boldVal ? 'bold' : 'normal',
    );
    ly += rowStep;
  };

  drawLeftRow('Nama', fullNameClean || '.......', shortColonX, shortValX, Boolean(fullNameClean));
  drawLeftRow('NIK', nikDisplay, shortColonX, shortValX);
  drawLeftRow('Jabatan / Posisi', positionClean, shortColonX, shortValX);

  const tahunanQtyVal = isTahunan
    ? paidPadded
      ? `${paidPadded} ( ${paidWord} ) hk.`
      : '.. ( ... ) hk.'
    : '-';
  const pentingQtyVal =
    isPaidLeaveActive && paidPadded
      ? `${paidPadded} ( ${paidWord} ) ${effectiveUnit}.`
      : '.. ( ... ) hk./ k.';
  const khususQtyVal =
    unpaidPadded
      ? `${unpaidPadded} ( ${unpaidWord} ) ${effectiveUnit}.`
      : '............... ( ............... ) hk.';

  drawLeftRow('Jumlah cuti yang diminta', tahunanQtyVal, longColonX, longValX);
  drawLeftRow('Izin dibayar perusahaan', pentingQtyVal, longColonX, longValX);
  drawLeftRow('Izin tidak dibayar perusahaan', khususQtyVal, longColonX, longValX);

  drawLeftRow(
    'Pelaksanaan cuti tahunan',
    isTahunan && leaveSplit.paidDays > 0
      ? paidDateRangeText
      : 'dari tgl. ...............  s/d tgl. ...............',
    longColonX,
    longValX,
  );
  drawLeftRow(
    'Pelaksanaan izin dibayar',
    isPaidLeaveActive && leaveSplit.paidDays > 0
      ? paidDateRangeText
      : 'dari tgl. ...............  s/d tgl. ...............',
    longColonX,
    longValX,
  );
  drawLeftRow(
    'Pelaksanaan izin tidak dibayar',
    leaveSplit.unpaidDays > 0
      ? unpaidDateRangeText
      : 'dari tgl. ...............  s/d tgl. ...............',
    longColonX,
    longValX,
  );

  // Footnote (*hk / *k.) & Employee Signature inside Left Panel
  const footY = Math.max(ly + 3.0, 88);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('*hk : hari kerja', lx, footY);
  doc.text('*k.  : kalender', lx, footY + 4.4);

  const cutiExplicitAlign = request.signatureConfig?.signatureAlignment;
  const cutiPanelLeftX = boxLeftX + 22;
  const cutiPanelRightX = splitX - 3.0;
  const cutiSigAlign: SignatureCityDateAlignment = cutiExplicitAlign ?? 'center';
  const empSigAnchorX =
    cutiExplicitAlign === 'left'
      ? cutiPanelLeftX
      : cutiExplicitAlign === 'center'
        ? (boxLeftX + splitX) / 2
        : cutiExplicitAlign === 'right'
          ? cutiPanelRightX
          : boxLeftX + 76;
  const city = resolveDocumentIssueCity(request.issueCity);
  const cityDateText = formatUmumCityDateLine(city, request.requestDate);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(toPdfSafeText(cityDateText), empSigAnchorX, footY, { align: cutiSigAlign });

  const persetujuanTopY = boxBottomY - persetujuanBoxH;
  const empSigLineY = Math.max(footY + SIGNATURE_RULE_GAP_MM, persetujuanTopY - 7.5);
  drawAlignedSignatureImageInSlot(doc, {
    dataUrl: request.details.employeeSignatureDataUrl,
    naturalWidth: request.details.employeeSignatureWidth,
    naturalHeight: request.details.employeeSignatureHeight,
    anchorX: empSigAnchorX,
    align: cutiSigAlign,
    slotTopY: footY + 2.2,
    slotBottomY: empSigLineY - 1.5,
    maxWidthMm: 44,
    minBoundX: boxLeftX + 2.5,
    maxBoundX: splitX - 2.5,
  });
  doc.setLineWidth(0.38);
  if (cutiSigAlign === 'left') {
    doc.line(empSigAnchorX, empSigLineY, empSigAnchorX + 48, empSigLineY);
  } else if (cutiSigAlign === 'right') {
    doc.line(empSigAnchorX - 48, empSigLineY, empSigAnchorX, empSigLineY);
  } else {
    doc.line(empSigAnchorX - 24, empSigLineY, empSigAnchorX + 24, empSigLineY);
  }
  doc.setFont(PDF_FONT_FAMILY, fullNameClean ? 'bold' : 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(`(${fullNameClean || 'Nama Karyawan'})`),
    empSigAnchorX,
    empSigLineY + 4.0,
    { align: cutiSigAlign },
  );

  // Persetujuan Sub-box (Bottom Left)
  doc.setLineWidth(0.32);
  doc.line(boxLeftX, persetujuanTopY, splitX, persetujuanTopY);
  doc.line(
    boxLeftX,
    persetujuanTopY + persetujuanStripH,
    splitX,
    persetujuanTopY + persetujuanStripH,
  );
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text('Persetujuan', boxLeftX + leftW / 2, persetujuanTopY + 3.85, {
    align: 'center',
  });

  const sigCfg = request.signatureConfig;
  const includeApprover =
    typeof sigCfg?.includeApproverSignature === 'boolean'
      ? sigCfg.includeApproverSignature
      : true;
  const resolvedManagerName = includeApprover
    ? formatContractPersonName(
        sigCfg?.approverName?.trim() ||
          request.details.supervisorName?.trim() ||
          fallbackSupervisorName?.trim() ||
          '',
      )
    : '';
  const mgrRoleHint =
    includeApprover &&
    (sigCfg?.approverTitle?.trim() ||
      fallbackSupervisorPosition?.trim() ||
      employeeRecord?.directSupervisorPosition?.trim() ||
      '');

  const mgrAnchorX =
    cutiExplicitAlign === 'left'
      ? boxLeftX + 3.0
      : cutiExplicitAlign === 'center'
        ? (boxLeftX + splitX) / 2
        : cutiExplicitAlign === 'right'
          ? cutiPanelRightX
          : boxLeftX + 43;
  const mgrNameY = boxBottomY - 8.5;
  if (includeApprover) {
    drawAlignedSignatureImageInSlot(doc, {
      dataUrl: sigCfg?.approverSignatureDataUrl,
      naturalWidth: sigCfg?.approverSignatureWidth,
      naturalHeight: sigCfg?.approverSignatureHeight,
      anchorX: mgrAnchorX,
      align: cutiSigAlign,
      slotTopY: persetujuanTopY + persetujuanStripH + 1.5,
      slotBottomY: mgrNameY - 3.2,
      maxWidthMm: 48,
      minBoundX: boxLeftX + 2.5,
      maxBoundX: splitX - 2.5,
    });
  }
  doc.setFont(PDF_FONT_FAMILY, resolvedManagerName ? 'bold' : 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(`(${resolvedManagerName || 'Nama Manager'})`),
    mgrAnchorX,
    mgrNameY,
    { align: cutiSigAlign },
  );
  if (mgrRoleHint && resolvedManagerName) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(mgrRoleHint), mgrAnchorX, mgrNameY + 3.8, {
      align: cutiSigAlign,
    });
    doc.setTextColor(...PDF_COLORS.inkBlack);
  }

  // Right Top Box — Generate by sistem Jpayroll
  const rx = splitX + 2.6;
  const jColonX = splitX + 31;
  const jValX = splitX + 33.5;

  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Generate by sistem Jpayroll', rx, bodyTopY + 5.2);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.text('Catatan', rx, bodyTopY + 11.0);

  const jRows: Array<{ label: string; value: string }> = [
    { label: 'Hak cuti tahun', value: `${jYear}  =  ${jQuota} hk.` },
    { label: 'Cuti yang diambil', value: `${jYear}  =  ${jTaken} hk.` },
    { label: 'Sisa cuti tahunan', value: `${jYear}  =  ${jRemaining} hk.` },
  ];
  let jy = bodyTopY + 16.5;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  for (const row of jRows) {
    doc.text(row.label, rx, jy);
    doc.text(':', jColonX, jy);
    fitSingleLineText(doc, row.value, jValX, jy, boxRightX - jValX - 2, 8.4);
    jy += 5.4;
  }

  // Right Bottom Box — KETERANGAN
  doc.setLineWidth(0.32);
  doc.line(splitX, jpayrollDividerY, boxRightX, jpayrollDividerY);
  doc.line(
    splitX,
    jpayrollDividerY + keterHeaderH,
    boxRightX,
    jpayrollDividerY + keterHeaderH,
  );

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(
    'KETERANGAN',
    splitX + rightW / 2,
    jpayrollDividerY + 4.6,
    { align: 'center' },
  );

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  doc.text('* Alasan izin/ cuti :', rx, jpayrollDividerY + keterHeaderH + 4.6);

  const dotsStr = buildWidthFittedDots(doc, rightW - 5.2, 8.4, 'normal');
  for (let lineIdx = 0; lineIdx < effectiveReasonLines; lineIdx++) {
    const baseLineY = keterTextStartY + lineIdx * reasonLineStep;
    const textLine = reasonWrappedLines[lineIdx];
    if (textLine) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(textLine, rx, baseLineY - 0.65);
    }
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.4);
    if (textLine) {
      doc.setTextColor(140, 148, 160);
    } else {
      doc.setTextColor(...PDF_COLORS.inkBlack);
    }
    doc.text(dotsStr, rx, baseLineY + 0.85);
  }
  doc.setTextColor(...PDF_COLORS.inkBlack);

  // Footer directly below outer box (matching public/form-permohonan-cuti.pdf)
  const formFooterY = boxBottomY + 4.3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(meta.formCode, boxLeftX + boxW / 2, formFooterY, {
    align: 'center',
  });
  doc.text(`Effective Date: ${meta.effectiveDateLabel}`, splitX + 4, formFooterY);

  // Optional Tembusan below the official box frame when explicitly filled
  const tembusanLines = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  if (tembusanLines.length > 0) {
    drawDocumentTembusanPdf(doc, {
      lines: tembusanLines,
      leftX: boxLeftX,
      startY: formFooterY + 8,
      maxWidthMm: boxW,
      bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
      newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
    });
  }

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount: doc.getNumberOfPages(),
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

function toIndonesianDaysWords(days: number): string {
  const words = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];
  const n = Math.floor(days);
  if (n <= 0) return '';
  if (n < 12) return words[n] ?? String(n);
  if (n < 20) return `${words[n - 10]} belas`;
  if (n < 100) {
    const tens = Math.floor(n / 10);
    const rem = n % 10;
    return `${words[tens]} puluh${rem > 0 ? ` ${words[rem]}` : ''}`;
  }
  return String(n);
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
  fallbackSupervisorPosition?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
    supervisorPosition: fallbackSupervisorPosition,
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
  fallbackSupervisorPosition?: string | null,
): GeneratedHrgaPdfResult {
  return buildStandardPermissionPdf({
    request,
    companyName,
    subtypeLabel,
    employeeRecord,
    supervisorName:
      request.details.supervisorName?.trim() || fallbackSupervisorName?.trim() || undefined,
    supervisorPosition: fallbackSupervisorPosition,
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
  fallbackSupervisorPosition?: string | null,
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
    supervisorPosition: fallbackSupervisorPosition,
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
  fallbackSupervisorPosition?: string | null,
  workWeek?: readonly number[],
  holidays?: readonly string[],
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('izin-tidak-masuk-kerja')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  const boxLeftX = 8;
  const boxRightX = 202;
  const boxW = boxRightX - boxLeftX; // 194mm
  const boxTopY = 18;
  const headerH = 20;
  const col1EndX = 44; // 36mm logo cell
  const splitX = 135; // 91mm title cell | 67mm right panel
  const leftW = splitX - boxLeftX; // 127mm
  const rightW = boxRightX - splitX; // 67mm

  const fullNameClean = request.employee.fullName?.trim()
    ? formatContractPersonName(request.employee.fullName)
    : '';
  const nikValue = resolveDispensasiEmployeeId(
    request.employee.employeeNumber,
    employeeRecord,
  );
  const nikDisplay = /^\.+$/.test(nikValue) ? '.......' : nikValue;
  const positionClean = request.employee.position?.trim() || '.......';
  const departmentClean = request.employee.department?.trim() || '.......';
  const effectiveUnit = request.details.dayUnit === 'k' ? 'k' : 'hk';

  const effectiveLeaveDates = resolveEffectiveLeaveDates({
    startDate: request.details.startDate || request.details.date,
    endDate: request.details.endDate || request.details.date,
    leaveDates: request.details.leaveDates,
  });
  const countedDates =
    effectiveUnit === 'hk' && workWeek && workWeek.length > 0
      ? filterWorkingDates(effectiveLeaveDates, workWeek, holidays ?? [])
      : effectiveLeaveDates;
  const unpaidDaysCount =
    effectiveUnit === 'k'
      ? effectiveLeaveDates.length > 0
        ? effectiveLeaveDates.length
        : typeof request.details.calendarDays === 'number' &&
            request.details.calendarDays > 0
          ? request.details.calendarDays
          : 1
      : typeof request.details.workingDays === 'number' &&
          request.details.workingDays > 0
        ? request.details.workingDays
        : countedDates.length > 0
          ? countedDates.length
          : effectiveLeaveDates.length > 0
            ? effectiveLeaveDates.length
            : 1;

  const unpaidPadded =
    unpaidDaysCount > 0 ? String(unpaidDaysCount).padStart(2, '0') : '';
  const unpaidWord =
    unpaidDaysCount > 0 ? toIndonesianDaysWords(unpaidDaysCount) : '';
  const dateRangeText =
    effectiveLeaveDates.length > 0
      ? formatLeaveExecutionDateText(
          effectiveLeaveDates[0],
          effectiveLeaveDates[effectiveLeaveDates.length - 1],
          { leaveDates: effectiveLeaveDates },
        )
      : 'dari tgl. ...............  s/d tgl. ...............';

  const reasonParts: string[] = [];
  const absenceCodeRaw = request.details.absenceCode?.trim() || 'FD';
  const codeLabel = formatLeaveAbsenceCodeLabel(absenceCodeRaw);
  if (codeLabel) {
    reasonParts.push(`Kode: ${codeLabel}`);
  } else {
    reasonParts.push(`Kode: ${absenceCodeRaw} — Izin Tidak Dibayar`);
  }
  if (request.details.customReasonLabel?.trim()) {
    reasonParts.push(`Keperluan: ${request.details.customReasonLabel.trim()}`);
  }
  if (request.details.reason?.trim()) {
    reasonParts.push(request.details.reason.trim());
  }
  const extraParts: string[] = [];
  if (request.details.contactDuringAbsence?.trim()) {
    extraParts.push(`Kontak: ${request.details.contactDuringAbsence.trim()}`);
  }
  if (request.details.handoverTo?.trim()) {
    extraParts.push(
      `Pengalihan tugas: ${formatContractPersonName(request.details.handoverTo)}`,
    );
  }
  if (request.details.handoverNotes?.trim()) {
    extraParts.push(`Catatan serah terima: ${request.details.handoverNotes.trim()}`);
  }
  const attachmentList = request.details.attachments ?? [];
  if (attachmentList.length > 0) {
    const names = attachmentList.map((att) => att.name).join(', ');
    extraParts.push(`Lampiran: ${attachmentList.length} berkas (${names})`);
  }
  if (request.details.attachmentNote?.trim()) {
    extraParts.push(`Dokumen pendukung: ${request.details.attachmentNote.trim()}`);
  }
  if (extraParts.length > 0) {
    reasonParts.push(extraParts.join(' · '));
  }

  const keterText = reasonParts.join('\n').trim();
  const keterInnerW = rightW - 6;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  const reasonWrappedLines = keterText
    ? (doc.splitTextToSize(toPdfSafeText(keterText), keterInnerW) as string[])
    : [];

  const minDottedLines = 5;
  const effectiveReasonLines = Math.max(minDottedLines, reasonWrappedLines.length);
  const reasonLineStep = 5.3;

  const bodyTopY = boxTopY + headerH; // 38
  const jpayrollDividerY = bodyTopY + 57; // 95 (right side split)
  const keterHeaderH = 6.5;
  const keterTextStartY = jpayrollDividerY + keterHeaderH + 10.5;
  const persetujuanStripH = 5.4;
  const persetujuanBoxH = persetujuanStripH + SIGNATURE_LINE_GAP_MM + 8.5;
  const minFootY = Math.max(bodyTopY + 5.6 + 9 * 4.65 + 3.0, 88);
  const minPersetujuanTopY = minFootY + SIGNATURE_RULE_GAP_MM + 7.5;
  const boxBottomY = Math.max(
    141,
    keterTextStartY + effectiveReasonLines * reasonLineStep + 3,
    minPersetujuanTopY + persetujuanBoxH,
  );
  const totalBoxH = boxBottomY - boxTopY;

  // Outer Frame & Structural Borders (identical to PMPI-HRD-FRM-01-001)
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.32);
  doc.rect(boxLeftX, boxTopY, boxW, totalBoxH);

  doc.line(boxLeftX, bodyTopY, boxRightX, bodyTopY);
  doc.line(col1EndX, boxTopY, col1EndX, bodyTopY);
  doc.line(splitX, boxTopY, splitX, boxBottomY);

  // Top-left PMPI Logo
  const logoW = 31;
  const logoH = logoW / (640 / 136);
  doc.addImage(
    PMPI_PKWT_LOGO_DATA_URL,
    'PNG',
    boxLeftX + (col1EndX - boxLeftX - logoW) / 2,
    boxTopY + (headerH - logoH) / 2,
    logoW,
    logoH,
  );

  // Top-center Title
  const titleCenterX = (col1EndX + splitX) / 2;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('FORM', titleCenterX, boxTopY + 6.3, { align: 'center' });
  doc.text('PERMOHONAN IZIN', titleCenterX, boxTopY + 11.3, { align: 'center' });
  doc.text('TIDAK MASUK KERJA', titleCenterX, boxTopY + 16.3, { align: 'center' });

  // Top-right Dept./ Bagian
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.8);
  fitSingleLineText(
    doc,
    `Dept./ Bagian : ${departmentClean}`,
    splitX + 2.5,
    boxTopY + 9.2,
    rightW - 5,
    8.8,
  );

  // Left Panel — Rows (same rhythm as permohonan-cuti, focused on unpaid leave)
  const lx = boxLeftX + 2.8;
  const shortColonX = boxLeftX + 29;
  const shortValX = boxLeftX + 31.2;
  const longColonX = boxLeftX + 49;
  const longValX = boxLeftX + 51.2;
  let ly = bodyTopY + 5.6;
  const rowStep = 4.65;

  const drawLeftRow = (
    label: string,
    value: string,
    colonX: number,
    valX: number,
    boldVal = false,
  ) => {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(label), lx, ly);
    doc.text(':', colonX, ly);
    fitSingleLineText(
      doc,
      value,
      valX,
      ly,
      splitX - valX - 2.2,
      8.6,
      boldVal ? 'bold' : 'normal',
    );
    ly += rowStep;
  };

  drawLeftRow('Nama', fullNameClean || '.......', shortColonX, shortValX, Boolean(fullNameClean));
  drawLeftRow('NIK', nikDisplay, shortColonX, shortValX);
  drawLeftRow('Jabatan / Posisi', positionClean, shortColonX, shortValX);

  drawLeftRow(
    'Jenis izin yang diminta',
    subtypeLabel?.trim() || 'Izin Tidak Dibayar',
    longColonX,
    longValX,
  );
  drawLeftRow(
    'Status pembayaran',
    'Tidak dibayar perusahaan (FD)',
    longColonX,
    longValX,
  );
  drawLeftRow(
    'Izin tidak dibayar perusahaan',
    unpaidPadded
      ? `${unpaidPadded} ( ${unpaidWord} ) ${effectiveUnit}.`
      : '............... ( ............... ) hk.',
    longColonX,
    longValX,
  );
  drawLeftRow(
    'Pelaksanaan izin tidak dibayar',
    dateRangeText,
    longColonX,
    longValX,
  );

  // Footnote (*hk / *k.) & Employee Signature inside Left Panel
  const footY = Math.max(ly + 3.0, 88);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('*hk : hari kerja', lx, footY);
  doc.text('*k.  : kalender', lx, footY + 4.4);

  const izinExplicitAlign = request.signatureConfig?.signatureAlignment;
  const izinPanelLeftX = boxLeftX + 22;
  const izinPanelRightX = splitX - 3.0;
  const izinSigAlign: SignatureCityDateAlignment = izinExplicitAlign ?? 'center';
  const empSigAnchorX =
    izinExplicitAlign === 'left'
      ? izinPanelLeftX
      : izinExplicitAlign === 'center'
        ? (boxLeftX + splitX) / 2
        : izinExplicitAlign === 'right'
          ? izinPanelRightX
          : boxLeftX + 76;
  const city = resolveDocumentIssueCity(request.issueCity);
  const cityDateText = formatUmumCityDateLine(city, request.requestDate);
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(toPdfSafeText(cityDateText), empSigAnchorX, footY, { align: izinSigAlign });

  const persetujuanTopY = boxBottomY - persetujuanBoxH;
  const empSigLineY = Math.max(footY + SIGNATURE_RULE_GAP_MM, persetujuanTopY - 7.5);
  drawAlignedSignatureImageInSlot(doc, {
    dataUrl: request.details.employeeSignatureDataUrl,
    naturalWidth: request.details.employeeSignatureWidth,
    naturalHeight: request.details.employeeSignatureHeight,
    anchorX: empSigAnchorX,
    align: izinSigAlign,
    slotTopY: footY + 2.2,
    slotBottomY: empSigLineY - 1.5,
    maxWidthMm: 44,
    minBoundX: boxLeftX + 2.5,
    maxBoundX: splitX - 2.5,
  });
  doc.setLineWidth(0.38);
  if (izinSigAlign === 'left') {
    doc.line(empSigAnchorX, empSigLineY, empSigAnchorX + 48, empSigLineY);
  } else if (izinSigAlign === 'right') {
    doc.line(empSigAnchorX - 48, empSigLineY, empSigAnchorX, empSigLineY);
  } else {
    doc.line(empSigAnchorX - 24, empSigLineY, empSigAnchorX + 24, empSigLineY);
  }
  doc.setFont(PDF_FONT_FAMILY, fullNameClean ? 'bold' : 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(`(${fullNameClean || 'Nama Karyawan'})`),
    empSigAnchorX,
    empSigLineY + 4.0,
    { align: izinSigAlign },
  );

  // Persetujuan Sub-box (Bottom Left)
  doc.setLineWidth(0.32);
  doc.line(boxLeftX, persetujuanTopY, splitX, persetujuanTopY);
  doc.line(
    boxLeftX,
    persetujuanTopY + persetujuanStripH,
    splitX,
    persetujuanTopY + persetujuanStripH,
  );
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text('Persetujuan', boxLeftX + leftW / 2, persetujuanTopY + 3.85, {
    align: 'center',
  });

  const sigCfg = request.signatureConfig;
  const includeApprover =
    typeof sigCfg?.includeApproverSignature === 'boolean'
      ? sigCfg.includeApproverSignature
      : true;
  const resolvedManagerName = includeApprover
    ? formatContractPersonName(
        sigCfg?.approverName?.trim() ||
          request.details.supervisorName?.trim() ||
          fallbackSupervisorName?.trim() ||
          '',
      )
    : '';
  const mgrRoleHint =
    includeApprover &&
    (sigCfg?.approverTitle?.trim() ||
      fallbackSupervisorPosition?.trim() ||
      employeeRecord?.directSupervisorPosition?.trim() ||
      '');

  const mgrAnchorX =
    izinExplicitAlign === 'left'
      ? boxLeftX + 3.0
      : izinExplicitAlign === 'center'
        ? (boxLeftX + splitX) / 2
        : izinExplicitAlign === 'right'
          ? izinPanelRightX
          : boxLeftX + 43;
  const mgrNameY = boxBottomY - 8.5;
  if (includeApprover) {
    drawAlignedSignatureImageInSlot(doc, {
      dataUrl: sigCfg?.approverSignatureDataUrl,
      naturalWidth: sigCfg?.approverSignatureWidth,
      naturalHeight: sigCfg?.approverSignatureHeight,
      anchorX: mgrAnchorX,
      align: izinSigAlign,
      slotTopY: persetujuanTopY + persetujuanStripH + 1.5,
      slotBottomY: mgrNameY - 3.2,
      maxWidthMm: 48,
      minBoundX: boxLeftX + 2.5,
      maxBoundX: splitX - 2.5,
    });
  }
  doc.setFont(PDF_FONT_FAMILY, resolvedManagerName ? 'bold' : 'normal');
  doc.setFontSize(8.6);
  doc.text(
    toPdfSafeText(`(${resolvedManagerName || 'Nama Manager'})`),
    mgrAnchorX,
    mgrNameY,
    { align: izinSigAlign },
  );
  if (mgrRoleHint && resolvedManagerName) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(mgrRoleHint), mgrAnchorX, mgrNameY + 3.8, {
      align: izinSigAlign,
    });
    doc.setTextColor(...PDF_COLORS.inkBlack);
  }

  // Right Top Box — Generate by sistem Jpayroll (Unpaid Leave / FD)
  const rx = splitX + 2.6;
  const jColonX = splitX + 31;
  const jValX = splitX + 33.5;

  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(7.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('Generate by sistem Jpayroll', rx, bodyTopY + 5.2);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.6);
  doc.text('Catatan', rx, bodyTopY + 11.0);

  const jRows: Array<{ label: string; value: string }> = [
    { label: 'Kode absen', value: `${absenceCodeRaw} (Tidak Dibayar)` },
    { label: 'Status bayar', value: 'Potongan gaji' },
    { label: 'Jumlah hari', value: `${unpaidPadded || '..'} ${effectiveUnit}.` },
  ];
  let jy = bodyTopY + 16.5;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  for (const row of jRows) {
    doc.text(row.label, rx, jy);
    doc.text(':', jColonX, jy);
    fitSingleLineText(doc, row.value, jValX, jy, boxRightX - jValX - 2, 8.4);
    jy += 5.4;
  }

  // Right Bottom Box — KETERANGAN
  doc.setLineWidth(0.32);
  doc.line(splitX, jpayrollDividerY, boxRightX, jpayrollDividerY);
  doc.line(
    splitX,
    jpayrollDividerY + keterHeaderH,
    boxRightX,
    jpayrollDividerY + keterHeaderH,
  );

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.text(
    'KETERANGAN',
    splitX + rightW / 2,
    jpayrollDividerY + 4.6,
    { align: 'center' },
  );

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  doc.text('* Alasan izin :', rx, jpayrollDividerY + keterHeaderH + 4.6);

  const dotsStr = buildWidthFittedDots(doc, rightW - 5.2, 8.4, 'normal');
  for (let lineIdx = 0; lineIdx < effectiveReasonLines; lineIdx++) {
    const baseLineY = keterTextStartY + lineIdx * reasonLineStep;
    const textLine = reasonWrappedLines[lineIdx];
    if (textLine) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(textLine, rx, baseLineY - 0.65);
    }
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.4);
    if (textLine) {
      doc.setTextColor(140, 148, 160);
    } else {
      doc.setTextColor(...PDF_COLORS.inkBlack);
    }
    doc.text(dotsStr, rx, baseLineY + 0.85);
  }
  doc.setTextColor(...PDF_COLORS.inkBlack);

  // Footer directly below outer box
  const formFooterY = boxBottomY + 4.3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(meta.formCode, boxLeftX + boxW / 2, formFooterY, {
    align: 'center',
  });
  doc.text(`Effective Date: ${meta.effectiveDateLabel}`, splitX + 4, formFooterY);

  const tembusanLines = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  if (tembusanLines.length > 0) {
    drawDocumentTembusanPdf(doc, {
      lines: tembusanLines,
      leftX: boxLeftX,
      startY: formFooterY + 8,
      maxWidthMm: boxW,
      bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
      newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
    });
  }

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount: doc.getNumberOfPages(),
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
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

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'pengajuan-tali-asih',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Dibuat oleh,',
        roleTitle: 'HRGA Manager',
      },
    ],
    signatureConfig: request.signatureConfig,
  });

  const sigBottomY = drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      request.requestDate,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const taliAsihTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: taliAsihTembusan,
    leftX,
    startY: sigBottomY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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

function formatLupaAbsenTimeLabel(raw?: string | null): string {
  const clean = (raw ?? '').trim();
  if (!clean) return '';
  return clean.replace(':', '.');
}

function resolveLupaAbsenKeteranganFallback(typeCode: string): string {
  switch (typeCode) {
    case 'LUPA_ABSEN_MASUK':
      return 'Tidak Absen Masuk';
    case 'LUPA_ABSEN_PULANG':
      return 'Tidak Absen Keluar';
    case 'LUPA_ABSEN_MASUK_PULANG':
      return 'Tidak Absen Masuk & Keluar';
    default:
      return '';
  }
}

interface NormalizedLupaAbsenRow {
  employeeName: string;
  checkInTime: string;
  checkOutTime: string;
  shift: string;
  keterangan: string;
}

function resolveLupaAbsenRows(
  request: Extract<SubmissionRequest, { category: 'lupa-absen' }>,
): NormalizedLupaAbsenRow[] {
  if (Array.isArray(request.details.entries)) {
    return request.details.entries
      .map((entry) => ({
        employeeName: entry.employeeName?.trim()
          ? formatContractPersonName(entry.employeeName)
          : '',
        checkInTime: formatLupaAbsenTimeLabel(entry.checkInTime),
        checkOutTime: formatLupaAbsenTimeLabel(entry.checkOutTime),
        shift: (entry.shift ?? '').trim(),
        keterangan: (entry.keterangan ?? '').trim(),
      }))
      .filter(
        (row) =>
          row.employeeName ||
          row.checkInTime ||
          row.checkOutTime ||
          row.shift ||
          row.keterangan,
      );
  }

  const fallbackName = request.employee.fullName?.trim()
    ? formatContractPersonName(request.employee.fullName)
    : '';
  const fallbackKet =
    resolveLupaAbsenKeteranganFallback(request.details.typeCode) ||
    request.details.reason?.trim() ||
    '';

  if (!fallbackName && !request.details.actualInTime && !request.details.actualOutTime) {
    return [];
  }

  return [
    {
      employeeName: fallbackName,
      checkInTime: formatLupaAbsenTimeLabel(request.details.actualInTime),
      checkOutTime: formatLupaAbsenTimeLabel(request.details.actualOutTime),
      shift: '',
      keterangan: fallbackKet,
    },
  ];
}

// ---------------------------------------------------------------------------
// 6. PMPI-HRD-FRM-01-006 — Karyawan Lupa/ Tidak Absen (matching public/lupa-absen.pdf)
// ---------------------------------------------------------------------------
function buildLupaAbsenPdf(
  request: Extract<SubmissionRequest, { category: 'lupa-absen' }>,
  companyName: string,
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('lupa-absen')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  const font = 'helvetica';
  const boxLeftX = 8;
  const boxRightX = 202;
  const boxTopY = 10;

  // Company subtitle & document control text matching public/lupa-absen.pdf
  const subtitleText = (request.details.companySubtitle?.trim() || 'PT DEXTONE LEMINDO').toUpperCase();
  const titleText = meta.officialTitle; // KARYAWAN LUPA/ TIDAK ABSEN
  const departmentText =
    request.details.departmentLabel?.trim() ||
    request.employee.department?.trim() ||
    '';
  const supervisorTitleText =
    request.details.supervisorTitle?.trim() ||
    request.signatureConfig?.approverTitle?.trim() ||
    '....... Manager';

  // Weekday + formatted date matching "Hari/ Tanggal : ......., ... Desember 2026"
  const rawDate = request.details.date?.trim() || request.requestDate?.trim() || '';
  const dateDisplay = rawDate
    ? `${formatIndonesianWeekdayRange(rawDate, rawDate)}, ${formatUmumDateOrDots(rawDate, '................')}`
    : '......., ... ................ 20..';

  const rows = resolveLupaAbsenRows(request);
  const minRows = 9;
  const totalDisplayRows = Math.max(minRows, rows.length);

  // Header layout geometry
  const logoW = 55;
  const logoH = logoW / (640 / 136); // ~11.69mm
  const titleX1 = 72;
  const titleX2 = 152;
  const titleCenterX = (titleX1 + titleX2) / 2;

  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', boxLeftX + 3.5, boxTopY + 5.2, logoW, logoH);

  // Center Title + divider + PT DEXTONE LEMINDO
  let titleFontSize = 11.4;
  doc.setFont(font, 'bold');
  doc.setFontSize(titleFontSize);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  const titleMaxW = titleX2 - titleX1 - 2;
  while (titleFontSize > 8.8 && doc.getTextWidth(toPdfSafeText(titleText)) > titleMaxW) {
    titleFontSize -= 0.3;
    doc.setFontSize(titleFontSize);
  }
  doc.text(toPdfSafeText(titleText), titleCenterX, boxTopY + 9.2, { align: 'center' });

  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.45);
  doc.line(titleX1, boxTopY + 12.2, titleX2, boxTopY + 12.2);

  let subtitleFontSize = 10.6;
  doc.setFont(font, 'bold');
  doc.setFontSize(subtitleFontSize);
  while (subtitleFontSize > 8.0 && doc.getTextWidth(toPdfSafeText(subtitleText)) > titleMaxW) {
    subtitleFontSize -= 0.3;
    doc.setFontSize(subtitleFontSize);
  }
  doc.text(toPdfSafeText(subtitleText), titleCenterX, boxTopY + 17.2, { align: 'center' });

  // Top-right Form Control (plain text matching public/lupa-absen.pdf)
  const ctrlX = 157;
  doc.setFont(font, 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(meta.formCode), ctrlX, boxTopY + 5.8);
  doc.text(toPdfSafeText(`Effective Date: ${meta.effectiveDateLabel}`), ctrlX, boxTopY + 10.5);

  // Intro & Metadata rows
  const textLeftX = boxLeftX + 3.2;
  let y = boxTopY + 28.0;
  doc.setFont(font, 'normal');
  doc.setFontSize(9.4);
  doc.text('Nama-nama yang tidak absen dibawah ini:', textLeftX, y);

  y += 10.5;
  doc.text('Hari/ Tanggal', textLeftX, y);
  doc.text(':', textLeftX + 27, y);
  doc.text(toPdfSafeText(dateDisplay), textLeftX + 30, y);
  doc.setLineWidth(0.28);
  doc.line(textLeftX + 27, y + 1.1, boxRightX - 30, y + 1.1);

  y += 9.5;
  doc.text('Dept./ Bagian', textLeftX, y);
  doc.text(':', textLeftX + 27, y);
  doc.text(toPdfSafeText(departmentText || '..........'), textLeftX + 30, y);

  // 6-column table matching public/lupa-absen.pdf
  const tableLeftX = boxLeftX + 2.5;
  const tableRightX = boxRightX - 2.5;
  const tableW = tableRightX - tableLeftX; // 189mm
  const colWidths = [10, 56, 21, 21, 36, tableW - (10 + 56 + 21 + 21 + 36)]; // last = 45mm
  const colStarts: number[] = [];
  let cursorX = tableLeftX;
  for (const w of colWidths) {
    colStarts.push(cursorX);
    cursorX += w;
  }
  const headers = ['No', 'Nama', 'Jam Masuk', 'Jam Keluar', 'Shift', 'Keterangan'];

  y += 7.5;
  const headerH = 6.8;
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.3);
  doc.rect(tableLeftX, y, tableW, headerH);
  for (let i = 1; i < colStarts.length; i++) {
    doc.line(colStarts[i], y, colStarts[i], y + headerH);
  }
  doc.setFont(font, 'normal');
  doc.setFontSize(9.0);
  headers.forEach((label, idx) => {
    doc.text(label, colStarts[idx] + colWidths[idx] / 2, y + 4.6, { align: 'center' });
  });
  y += headerH;

  // Data rows (minimum 9 rows)
  const baseRowH = 6.1;
  const lineH = 3.9;
  doc.setFontSize(8.8);

  for (let r = 0; r < totalDisplayRows; r++) {
    const row = rows[r];
    const nameLines = row?.employeeName
      ? (doc.splitTextToSize(toPdfSafeText(row.employeeName), colWidths[1] - 3.6) as string[])
      : [];
    const shiftLines = row?.shift
      ? (doc.splitTextToSize(toPdfSafeText(row.shift), colWidths[4] - 2.8) as string[])
      : [];
    const ketLines = row?.keterangan
      ? (doc.splitTextToSize(toPdfSafeText(row.keterangan), colWidths[5] - 2.8) as string[])
      : [];
    const maxLines = Math.max(1, nameLines.length, shiftLines.length, ketLines.length);
    const rowH = Math.max(baseRowH, 2.2 + maxLines * lineH);

    // Draw row border & vertical column dividers
    doc.setLineWidth(0.26);
    doc.rect(tableLeftX, y, tableW, rowH);
    for (let i = 1; i < colStarts.length; i++) {
      doc.line(colStarts[i], y, colStarts[i], y + rowH);
    }

    if (row) {
      const midY = y + rowH / 2 + 1.1;
      doc.setFont(font, 'normal');
      doc.setFontSize(8.8);

      // No (centered)
      doc.text(String(r + 1), colStarts[0] + colWidths[0] / 2, midY, { align: 'center' });

      // Nama (left-aligned, vertically centered)
      const nameStartY = y + (rowH - nameLines.length * lineH) / 2 + 2.9;
      nameLines.forEach((line, idx) => {
        doc.text(line, colStarts[1] + 1.8, nameStartY + idx * lineH);
      });

      // Jam Masuk & Jam Keluar (centered)
      if (row.checkInTime) {
        doc.text(toPdfSafeText(row.checkInTime), colStarts[2] + colWidths[2] / 2, midY, {
          align: 'center',
        });
      }
      if (row.checkOutTime) {
        doc.text(toPdfSafeText(row.checkOutTime), colStarts[3] + colWidths[3] / 2, midY, {
          align: 'center',
        });
      }

      // Shift (centered)
      if (shiftLines.length > 0) {
        const shiftStartY = y + (rowH - shiftLines.length * lineH) / 2 + 2.9;
        shiftLines.forEach((line, idx) => {
          doc.text(line, colStarts[4] + colWidths[4] / 2, shiftStartY + idx * lineH, {
            align: 'center',
          });
        });
      }

      // Keterangan (centered)
      if (ketLines.length > 0) {
        const ketStartY = y + (rowH - ketLines.length * lineH) / 2 + 2.9;
        ketLines.forEach((line, idx) => {
          doc.text(line, colStarts[5] + colWidths[5] / 2, ketStartY + idx * lineH, {
            align: 'center',
          });
        });
      }
    }

    y += rowH;
  }

  // Closing text & Mengetahui Atasan signature block
  y += 8.8;
  doc.setFont(font, 'normal');
  doc.setFontSize(9.4);
  doc.text('Demikian laporan absensi karyawan', textLeftX, y);

  const lupaAlign = resolveCityDateAlignment(1, request.signatureConfig?.signatureAlignment);
  const sigLineW = 68;
  const sigLineX1 =
    lupaAlign === 'left'
      ? textLeftX
      : lupaAlign === 'center'
        ? (boxLeftX + boxRightX - sigLineW) / 2
        : boxRightX - 3.2 - sigLineW;
  const sigLineX2 = sigLineX1 + sigLineW;
  const sigAnchorX =
    lupaAlign === 'left'
      ? sigLineX1
      : lupaAlign === 'center'
        ? (sigLineX1 + sigLineX2) / 2
        : sigLineX2;

  y += 9.5;
  doc.text('Mengetahui Atasan', sigAnchorX, y, { align: lupaAlign });

  y += SIGNATURE_RULE_GAP_MM;
  doc.setLineWidth(0.32);
  doc.line(sigLineX1, y, sigLineX2, y);

  y += 4.6;
  doc.text(toPdfSafeText(supervisorTitleText), sigAnchorX, y, { align: lupaAlign });

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount: doc.getNumberOfPages(),
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
}

// ---------------------------------------------------------------------------
// 7. PMPI-HRD-FRM-01-007 — Form Permohonan Dispensasi Absensi
//    (matching public/form-dispen-2.pdf & public/form-dispen-2.md)
// ---------------------------------------------------------------------------
function buildDispensasiAbsensiPdf(
  request: Extract<SubmissionRequest, { category: 'dispensasi-karyawan' }>,
  companyName: string,
  _subtypeLabel: string,
  employeeRecord?: EmployeeRecord | null,
  fallbackSupervisorName?: string | null,
  fallbackSupervisorPosition?: string | null,
  employees?: readonly EmployeeRecord[],
  jobRoles?: readonly import('../data/schemas/job-role-schema').JobRole[],
): GeneratedHrgaPdfResult {
  const meta = getOfficialUmumFormMeta('dispensasi-karyawan')!;
  const doc = createA4PdfDoc({
    title: `${meta.officialTitle} - ${request.documentNumber}`,
    author: companyName,
  });

  const font = 'helvetica';
  const leftX = 22;
  const rightX = 188;
  const contentW = rightX - leftX; // 166mm
  const centerX = (leftX + rightX) / 2; // 105mm

  // Top Header — Logo (left) & plain control text (right, no box/border)
  const logoW = 54;
  const logoH = logoW / (640 / 136); // ~11.48mm
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', leftX, 14, logoW, logoH);

  const ctrlX = 142;
  doc.setFont(font, 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(meta.formCode), ctrlX, 18.0);
  doc.text(toPdfSafeText(`Effective Date : ${meta.effectiveDateLabel}`), ctrlX, 22.0);

  // Centered Bold Title (no border / no underline)
  doc.setFont(font, 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(meta.officialTitle), centerX, 41, { align: 'center' });

  // Resolve Identity Values
  const isManual = request.details.typeCode === 'DISPENSASI_MANUAL';
  const fullNameClean = request.employee.fullName?.trim()
    ? formatContractPersonName(request.employee.fullName)
    : '';
  const nikRaw = resolveDispensasiEmployeeId(
    request.employee.employeeNumber,
    employeeRecord,
  );
  const nikValue = /^\.+$/.test(nikRaw) ? '' : nikRaw;
  const departmentValue = request.employee.department?.trim() || '';
  const positionValue = request.employee.position?.trim() || '';

  // 4 Identity Rows with dotted lines
  const colonX = leftX + 41; // 63mm
  const valX = colonX + 3.0; // 66mm
  const valW = rightX - valX; // 122mm
  const identityDots = buildWidthFittedDots(doc, valW, 9.8, 'normal', font);
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Nama Karyawan', value: fullNameClean },
    { label: 'ID Karyawan/NIK', value: nikValue },
    { label: 'Jabatan', value: positionValue },
    { label: 'Departemen', value: departmentValue },
  ];

  let y = 55;
  const rowStep = 7.4;
  rows.forEach((row) => {
    doc.setFont(font, 'normal');
    doc.setFontSize(10.0);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(row.label), leftX, y);
    doc.text(':', colonX, y);

    if (row.value) {
      doc.setFont(font, 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(150, 156, 166);
      doc.text(identityDots, valX, y + 0.55);

      doc.setTextColor(...PDF_COLORS.inkBlack);
      fitSingleLineText(doc, row.value, valX + 0.8, y - 0.55, valW - 1.5, 9.9, 'normal', font);
    } else {
      doc.setFont(font, 'normal');
      doc.setFontSize(9.8);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(identityDots, valX, y + 0.25);
    }
    y += rowStep;
  });

  // JENIS DISPENSASI (tanpa checkbox; kapital, tebal, rata tengah: judul 10pt, isi 14pt)
  y += 6.0;
  doc.setFont(font, 'bold');
  doc.setFontSize(10.0);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('JENIS DISPENSASI', centerX, y, { align: 'center' });

  const dispensasiTypeHeading = resolveDispensasiTypeHeading(request.details.typeCode);
  y += 6.5;
  if (dispensasiTypeHeading) {
    const safeHeading = toPdfSafeText(dispensasiTypeHeading);
    let headingSize = 14.0;
    doc.setFont(font, 'bold');
    doc.setFontSize(headingSize);
    while (headingSize > 10.5 && doc.getTextWidth(safeHeading) > contentW) {
      headingSize -= 0.25;
      doc.setFontSize(headingSize);
    }
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(safeHeading, centerX, y, { align: 'center' });
  } else {
    const blankTypeDotsW = 96;
    const blankTypeDots = buildWidthFittedDots(doc, blankTypeDotsW, 10.0, 'normal', font);
    doc.setFont(font, 'normal');
    doc.setFontSize(10.0);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(blankTypeDots, centerX, y, { align: 'center' });
  }
  y += 4.5;

  // Tabel rincian dispensasi di bawah jenis dispensasi (tanpa garis titik-titik)
  const detailColumns = buildDispensasiDetailTable({
    typeCode: request.details.typeCode,
    date: request.details.date,
    scheduledStartTime: request.details.scheduledStartTime,
    scheduledEndTime: request.details.scheduledEndTime,
    actualInTime: request.details.actualInTime,
    actualOutTime: request.details.actualOutTime,
    reason: request.details.reason,
    manualPresensiType: isManual ? request.details.manualPresensiType : undefined,
    witnessName: request.details.witnessName,
  });

  const colWidths = detailColumns.map((col) => contentW * col.widthRatio);
  const headerH = 7.2;
  const cellPadX = 2.6;
  const cellPadY = 2.0;
  const lineH = 4.2;

  doc.setFont(font, 'normal');
  doc.setFontSize(9.5);
  const wrappedByCol = detailColumns.map((col, idx) => {
    const innerW = Math.max(10, colWidths[idx] - cellPadX * 2);
    const safeVal = col.value ? toPdfSafeText(col.value) : '';
    return safeVal ? (doc.splitTextToSize(safeVal, innerW) as string[]) : [];
  });
  const maxLines = wrappedByCol.reduce((acc, lines) => Math.max(acc, lines.length), 1);
  const bodyH = Math.max(8.2, maxLines * lineH + cellPadY * 2);

  // Corporate blue table header & crisp borders
  doc.setFillColor(21, 82, 196);
  doc.rect(leftX, y, contentW, headerH, 'F');

  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.28);
  doc.rect(leftX, y, contentW, headerH + bodyH);
  doc.line(leftX, y + headerH, rightX, y + headerH);

  let colX = leftX;
  detailColumns.forEach((col, idx) => {
    const w = colWidths[idx];
    if (idx > 0) {
      // Subtle white divider inside blue header, crisp black divider in body row
      doc.setDrawColor(191, 219, 254);
      doc.setLineWidth(0.22);
      doc.line(colX, y + 0.25, colX, y + headerH - 0.25);

      doc.setDrawColor(...PDF_COLORS.inkBlack);
      doc.setLineWidth(0.28);
      doc.line(colX, y + headerH, colX, y + headerH + bodyH);
    }

    // Header text (bold, white, centered)
    doc.setFont(font, 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...PDF_COLORS.white);
    doc.text(toPdfSafeText(col.header), colX + w / 2, y + headerH / 2 + 1.15, {
      align: 'center',
    });

    // Body text (vertically centered in normal-height row)
    const lines = wrappedByCol[idx];
    if (lines.length > 0) {
      doc.setFont(font, 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      const totalTextH = lines.length * lineH;
      const startTextY = y + headerH + (bodyH - totalTextH) / 2 + 3.05;
      lines.forEach((line, lineIdx) => {
        const lineY = startTextY + lineIdx * lineH;
        if (col.align === 'center') {
          doc.text(line, colX + w / 2, lineY, { align: 'center' });
        } else {
          doc.text(line, colX + cellPadX, lineY);
        }
      });
    }

    colX += w;
  });

  y += headerH + bodyH + 8.5;
  doc.setFont(font, 'normal');
  doc.setFontSize(10.0);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  const statement =
    'Dengan mengajukan dispensasi ini, saya menyatakan bahwa informasi yang disampaikan benar dan dapat dipertanggungjawabkan.';
  const statementLines = doc.splitTextToSize(statement, contentW) as string[];
  statementLines.forEach((line) => {
    doc.text(line, leftX, y);
    y += 5.6;
  });

  // 3-Column Plain Signature Block:
  // Diajukan oleh, | Menyetujui, | Mengetahui,
  const sigCfg = request.signatureConfig;
  const includeAck =
    typeof sigCfg?.includeAckSignature === 'boolean'
      ? sigCfg.includeAckSignature
      : true;
  const includeApprover =
    typeof sigCfg?.includeApproverSignature === 'boolean'
      ? sigCfg.includeApproverSignature
      : true;

  const sigColumns: Array<{
    key: 'employee' | 'ack' | 'approver';
    header: string;
    label: string;
    subName?: string;
    isPlaceholderName?: boolean;
    drawBlankNameDots?: boolean;
  }> = [
    {
      key: 'employee',
      header: 'Diajukan oleh,',
      subName: fullNameClean || 'Nama Karyawan',
      isPlaceholderName: !fullNameClean,
      label: positionValue || 'Jabatan',
    },
  ];

  if (includeApprover) {
    const hierarchyApprover = resolveDispensasiApprover({
      department: request.employee.department,
      position: request.employee.position,
      employees,
      roles: jobRoles,
    });
    const approverTitle =
      sigCfg?.approverTitle?.trim() ||
      hierarchyApprover?.title ||
      fallbackSupervisorPosition?.trim() ||
      'Dept. Manager';
    const isSameSupervisorLevel =
      Boolean(fallbackSupervisorPosition?.trim()) &&
      fallbackSupervisorPosition!.trim().toLowerCase() === approverTitle.toLowerCase();
    const approverName = sigCfg?.approverName?.trim()
      ? formatContractPersonName(sigCfg.approverName)
      : isSameSupervisorLevel && fallbackSupervisorName?.trim()
        ? formatContractPersonName(fallbackSupervisorName)
        : hierarchyApprover?.name ||
          (!hierarchyApprover && fallbackSupervisorName?.trim()
            ? formatContractPersonName(fallbackSupervisorName)
            : '');
    sigColumns.push({
      key: 'approver',
      header: sigCfg?.approverLabel?.trim() || 'Menyetujui,',
      subName: approverName || undefined,
      drawBlankNameDots: !approverName,
      label: approverTitle,
    });
  }

  if (includeAck) {
    const hrgaSpv = resolveHrgaSpvSigner({
      employees,
      roles: jobRoles,
    });
    const ackName = sigCfg?.ackName?.trim()
      ? formatContractPersonName(sigCfg.ackName)
      : hrgaSpv.name;
    sigColumns.push({
      key: 'ack',
      header: sigCfg?.ackLabel?.trim() || 'Mengetahui,',
      subName: ackName || undefined,
      label: sigCfg?.ackTitle?.trim() || hrgaSpv.title,
    });
  }

  const dispenExplicitAlign = sigCfg?.signatureAlignment;
  const dispenAlign: SignatureCityDateAlignment = dispenExplicitAlign ?? 'center';
  const sigHeaderY = y + 9.0;
  const sigNameGapH = SIGNATURE_LINE_GAP_MM;
  const nameLineY = sigHeaderY + sigNameGapH;
  const sigBottomY = nameLineY + 4.5;
  const colW = contentW / sigColumns.length;
  const colPad = sigColumns.length === 1 ? 0 : 2;
  const maxSigTextW = colW - colPad * 2;
  // Full official Rp10.000 meterai signature slot between header descender and name ascender
  const sigSlotTopY = sigHeaderY + 1.8;
  const sigSlotBottomY = nameLineY - 3.0;
  const sigSlotH = Math.max(SIGNATURE_VISUAL_MAX_HEIGHT_MM, sigSlotBottomY - sigSlotTopY);
  const maxSigW = Math.min(54, colW - 6.0);

  const drawAlignedFittedText = (
    text: string,
    ax: number,
    ty: number,
    maxFontPt: number,
    minFontPt: number,
    style: 'normal' | 'bold',
  ) => {
    const safe = toPdfSafeText(text);
    let size = maxFontPt;
    doc.setFont(font, style);
    doc.setFontSize(size);
    while (size > minFontPt && doc.getTextWidth(safe) > maxSigTextW) {
      size = Math.max(minFontPt, size - 0.3);
      doc.setFontSize(size);
    }
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(safe, ax, ty, { align: dispenAlign });
  };

  sigColumns.forEach((col, idx) => {
    const geom = resolveBorderlessSignatureColumnGeometry({
      leftX,
      rightX: leftX + contentW,
      colCount: sigColumns.length,
      colIndex: idx,
      alignment: dispenAlign,
      wrapInsetMm: sigColumns.length === 1 ? 0 : 4,
    });
    const colAnchorX = geom.anchorX;
    doc.setFont(font, 'normal');
    doc.setFontSize(10.0);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(col.header), colAnchorX, sigHeaderY, { align: dispenAlign });

    const colSigDataUrl =
      col.key === 'employee'
        ? request.details.employeeSignatureDataUrl
        : col.key === 'approver'
          ? sigCfg?.approverSignatureDataUrl
          : undefined;
    const colSigWidth =
      col.key === 'employee'
        ? request.details.employeeSignatureWidth ?? 0
        : col.key === 'approver'
          ? sigCfg?.approverSignatureWidth ?? 0
          : 0;
    const colSigHeight =
      col.key === 'employee'
        ? request.details.employeeSignatureHeight ?? 0
        : col.key === 'approver'
          ? sigCfg?.approverSignatureHeight ?? 0
          : 0;

    if (colSigDataUrl && isSafeSignatureDataUrl(colSigDataUrl)) {
      const fitted = fitSignatureDimensions(
        colSigWidth,
        colSigHeight,
        maxSigW,
        sigSlotH,
      );
      const imgX =
        dispenAlign === 'left'
          ? colAnchorX
          : dispenAlign === 'right'
            ? colAnchorX - fitted.width
            : colAnchorX - fitted.width / 2;
      const imgY = sigSlotTopY + (sigSlotH - fitted.height) / 2;
      const imgFmt = detectImageDataUrlFormat(colSigDataUrl);
      try {
        doc.addImage(
          colSigDataUrl,
          imgFmt,
          imgX,
          imgY,
          fitted.width,
          fitted.height,
          undefined,
          'FAST',
        );
      } catch {
        // Ignore invalid/corrupted signature image so PDF export still succeeds
      }
    }

    if (col.subName) {
      drawAlignedFittedText(
        col.subName,
        colAnchorX,
        nameLineY,
        9.4,
        7.5,
        col.isPlaceholderName ? 'normal' : 'bold',
      );
    } else if (col.drawBlankNameDots) {
      const blankDots = buildWidthFittedDots(doc, Math.min(38, maxSigTextW - 4), 9.0, 'normal', font);
      doc.setFont(font, 'normal');
      doc.setFontSize(9.0);
      doc.setTextColor(120, 128, 138);
      doc.text(blankDots, colAnchorX, nameLineY, { align: dispenAlign });
    }

    drawAlignedFittedText(col.label, colAnchorX, sigBottomY, 9.5, 7.2, 'normal');
  });

  // Optional Tembusan only when explicitly filled
  const tembusanLines = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  let afterSignaturesY = sigBottomY;
  if (tembusanLines.length > 0) {
    afterSignaturesY = drawDocumentTembusanPdf(doc, {
      lines: tembusanLines,
      leftX,
      startY: sigBottomY + 10,
      maxWidthMm: contentW,
      bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
      newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
    });
  }

  // Optional conditional attachment section: dashed divider + Lampiran ONLY when an attachment exists.
  // Layout: right-corner image (auto-cropped/fitted to stay on page 1) + vertically centered left caption.
  const attachmentNoteText = request.details.attachmentNote?.trim() ?? '';
  const attachmentImageUrl = isSafeAttachmentImageDataUrl(
    request.details.attachmentImageDataUrl,
  )
    ? request.details.attachmentImageDataUrl
    : null;
  const hasAttachment = Boolean(attachmentImageUrl) || Boolean(attachmentNoteText);

  if (hasAttachment) {
    const attachmentDividerY = Math.min(afterSignaturesY + 11, 240);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.35);
    doc.setLineDashPattern([2.4, 2.0], 0);
    doc.line(leftX, attachmentDividerY, rightX, attachmentDividerY);
    doc.setLineDashPattern([], 0);

    const areaTopY = attachmentDividerY + 5.5;
    const bottomLimitY = 283.0;
    const availableH = Math.max(18, bottomLimitY - areaTopY);

    if (attachmentImageUrl) {
      const natW = request.details.attachmentImageWidth ?? 0;
      const natH = request.details.attachmentImageHeight ?? 0;
      const maxImgW = 88.0;
      const fittedPlan = computeAttachmentCropAndFit({
        naturalWidth: natW,
        naturalHeight: natH,
        maxWidthMm: maxImgW,
        maxHeightMm: availableH,
      });

      // Preserve exact source ratio inside PDF slot (browser upload already auto-crops tall images)
      const safeFit =
        fittedPlan.cropped && natW > 0 && natH > 0
          ? fitSignatureDimensions(natW, natH, maxImgW, availableH)
          : { width: fittedPlan.drawWidthMm, height: fittedPlan.drawHeightMm };

      const imgX = rightX - safeFit.width;
      const imgY = areaTopY;
      const imgFmt = detectImageDataUrlFormat(attachmentImageUrl);
      try {
        doc.setDrawColor(203, 213, 225);
        doc.setLineWidth(0.25);
        doc.rect(imgX, imgY, safeFit.width, safeFit.height);
        doc.addImage(
          attachmentImageUrl,
          imgFmt,
          imgX,
          imgY,
          safeFit.width,
          safeFit.height,
          undefined,
          'FAST',
        );
      } catch {
        // Ignore corrupted image payload so PDF export still succeeds
      }

      // Left column text — vertically centered relative to the image area
      const leftColW = Math.max(36, imgX - leftX - 8.0);
      doc.setFont(font, 'normal');
      doc.setFontSize(8.8);
      const noteLines = attachmentNoteText
        ? (doc.splitTextToSize(toPdfSafeText(attachmentNoteText), leftColW) as string[])
        : [];
      const maxNoteLines = Math.max(1, Math.floor((safeFit.height - 6) / 4.2));
      const renderedNoteLines = noteLines.slice(0, maxNoteLines);

      const labelH = 3.6;
      const noteLineH = 4.2;
      const gapAfterLabel = renderedNoteLines.length > 0 ? 2.2 : 0;
      const totalBlockH =
        labelH + gapAfterLabel + renderedNoteLines.length * noteLineH;
      const blockTopY = imgY + Math.max(0, (safeFit.height - totalBlockH) / 2);

      doc.setFont(font, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text('Lampiran', leftX, blockTopY + 3.0);

      if (renderedNoteLines.length > 0) {
        doc.setFont(font, 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(71, 85, 105);
        let textY = blockTopY + labelH + gapAfterLabel + 2.4;
        renderedNoteLines.forEach((line) => {
          doc.text(line, leftX, textY);
          textY += noteLineH;
        });
      }
    } else {
      // Text-only attachment note (no image)
      doc.setFont(font, 'normal');
      doc.setFontSize(9.0);
      const noteLines = (
        doc.splitTextToSize(toPdfSafeText(attachmentNoteText), contentW - 22) as string[]
      ).slice(0, 5);
      const blockH = Math.max(16, noteLines.length * 4.4 + 6);
      const centerBaselineY = areaTopY + blockH / 2 - ((noteLines.length - 1) * 4.4) / 2;

      doc.setFont(font, 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text('Lampiran', leftX, areaTopY + blockH / 2 + 1.0);

      doc.setFont(font, 'normal');
      doc.setFontSize(9.0);
      doc.setTextColor(71, 85, 105);
      noteLines.forEach((line, idx) => {
        doc.text(line, leftX + 22, centerBaselineY + idx * 4.4);
      });
    }
  }

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount: doc.getNumberOfPages(),
    title: `${meta.officialTitle} (${request.documentNumber})`,
  };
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

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'surat-perintah',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Pemberi Tugas,',
        roleTitle: request.details.issuerTitle?.trim() || 'Atasan / Pimpinan',
        signerName: request.details.issuerName,
      },
    ],
    signatureConfig: request.signatureConfig,
  });

  const sigBottomY = drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      request.requestDate,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const perintahTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: perintahTembusan,
    leftX,
    startY: sigBottomY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'permohonan-tenaga-kerja',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Pemohon,',
        roleTitle: request.employee.position || 'Kepala Unit',
        signerName: request.employee.fullName,
      },
    ],
    signatureConfig: request.signatureConfig,
  });

  const sigBottomY = drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      request.requestDate,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const ptkTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: ptkTembusan,
    leftX,
    startY: sigBottomY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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
  const sigLayout = resolveCombinedSignatureColumns({
    category: 'mutasi-demosi',
    primaryColumns: [
      { key: 'primary', header: 'Pemohon,', roleTitle: 'Atasan / Unit' },
    ],
    signatureConfig: request.signatureConfig,
  });

  const sigBottomY = drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      request.requestDate,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const mutasiTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: mutasiTembusan,
    leftX,
    startY: sigBottomY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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
  fallbackSupervisorPosition?: string | null,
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

  const resolvedSpSupervisorTitle =
    fallbackSupervisorPosition?.trim() ||
    resolveDefaultSupervisorPosition(request.employee.position) ||
    'Kepala Unit';

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'surat-peringatan',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Dibuat oleh,',
        roleTitle: resolvedSpSupervisorTitle,
        signerName:
          request.details.requesterName?.trim() ||
          fallbackSupervisorName?.trim() ||
          undefined,
      },
    ],
    signatureConfig: request.signatureConfig,
  });

  const sigBottomY = drawSignatureGrid(doc, {
    x: leftX,
    y,
    width,
    cityDateText: formatUmumCityDateLine(
      resolveDocumentIssueCity(request.issueCity),
      request.requestDate,
    ),
    columns: sigLayout.columns,
    alignment: sigLayout.cityDateAlignment,
  });

  const spTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: spTembusan,
    leftX,
    startY: sigBottomY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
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
// 13. Surat Pengunduran Diri (Template Karyawan — TANPA Kop Surat)
// ---------------------------------------------------------------------------
export function buildSuratPengunduranDiriPdf(
  request: Extract<SubmissionRequest, { category: 'surat-pengunduran-diri' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const doc = createA4PdfDoc();
  const leftX = 25;
  const rightX = 185;
  const width = rightX - leftX;
  const bodyFont = 10.5;
  const lineH = 5.35;
  const bottomLimit = OFFICIAL_DOC_BOTTOM_LIMIT_MM;
  const onNewPage = () => OFFICIAL_DOC_MARGIN_TOP_MM;

  const empName =
    formatContractPersonName(request.employee.fullName) || '........................';
  const empNumber =
    request.employee.employeeNumber?.trim() || employeeRecord?.employeeCode?.trim() || '-';
  const empPosition =
    request.employee.position?.trim() || employeeRecord?.position?.trim() || '-';
  const empDepartment =
    request.employee.department?.trim() || employeeRecord?.department?.trim() || '-';
  const companyDisplay = companyName.trim() || PMPI_OFFICIAL_ENTITY.companyNameFull;
  const recipientTitle =
    request.details.recipientTitle?.trim() || 'HRGA Department / Pimpinan';
  const effectiveLabel = formatUmumDateOrDots(request.details.effectiveDate);
  const cityDateText = formatUmumCityDateLine(
    resolveDocumentIssueCity(request.issueCity),
    request.requestDate,
  );

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'surat-pengunduran-diri',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Hormat saya,',
        signerName: empName,
      },
    ],
    signatureConfig: request.signatureConfig,
  });

  // Intentionally NO kop surat — formal personal employee resignation letter
  let y = OFFICIAL_DOC_MARGIN_TOP_MM;
  drawRichCenteredLine(doc, {
    text: '**__SURAT PENGUNDURAN DIRI__**',
    y,
    fontSize: 14,
  });
  y += 10.5;

  const dateAlign: SignatureCityDateAlignment =
    request.signatureConfig?.signatureAlignment === 'left' ||
    request.signatureConfig?.signatureAlignment === 'center' ||
    request.signatureConfig?.signatureAlignment === 'right'
      ? request.signatureConfig.signatureAlignment
      : 'right';

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(bodyFont);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  const dateAnchorX =
    dateAlign === 'left' ? leftX : dateAlign === 'center' ? (leftX + rightX) / 2 : rightX;
  doc.text(toPdfSafeText(cityDateText), dateAnchorX, y, { align: dateAlign });
  y += 9.5;

  // Recipient block
  doc.text('Kepada Yth.', leftX, y);
  y += lineH;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.text(toPdfSafeText(recipientTitle), leftX, y);
  y += lineH;
  doc.text(toPdfSafeText(companyDisplay), leftX, y);
  y += lineH;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.text('di Tempat', leftX, y);
  y += 8.5;

  // Subject
  y = drawRichParagraph(doc, {
    text: '**Perihal : Surat Pengunduran Diri**',
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    spaceAfterMm: 6.5,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(bodyFont);
  doc.text('Dengan hormat,', leftX, y);
  y += 6;

  y = drawRichParagraph(doc, {
    text: 'Saya yang bertanda tangan di bawah ini:',
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    spaceAfterMm: 2.5,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  // Identity rows (colon-aligned)
  const idRows: Array<{ label: string; value: string }> = [
    { label: 'Nama Lengkap', value: empName },
    { label: 'NIK / ID Karyawan', value: empNumber },
    { label: 'Jabatan', value: empPosition },
    { label: 'Departemen / Divisi', value: empDepartment },
  ];

  for (const row of idRows) {
    y = ensurePdfPageSpace(doc, y, lineH + 1, { bottomLimitMm: bottomLimit, onNewPage });
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(bodyFont);
    doc.text(row.label, leftX + 6, y);
    doc.text(':', leftX + 52, y);
    const wrapped = doc.splitTextToSize(toPdfSafeText(row.value), width - 57) as string[];
    wrapped.forEach((line, idx) => {
      doc.text(line, leftX + 56, y + idx * lineH);
    });
    y += Math.max(1, wrapped.length) * lineH + 0.3;
  }

  y += 4;
  const reasonTrimmed = request.details.reason?.trim();
  const resignationText = reasonTrimmed
    ? `Dengan surat ini, saya bermaksud mengajukan permohonan pengunduran diri dari jabatan saya sebagai ${empPosition} di ${companyDisplay}, yang akan berlaku efektif terhitung sejak tanggal **${effectiveLabel}** (hari terakhir bekerja). Adapun pengunduran diri ini saya ajukan dikarenakan ${reasonTrimmed}.`
    : `Dengan surat ini, saya bermaksud mengajukan permohonan pengunduran diri dari jabatan saya sebagai ${empPosition} di ${companyDisplay}, atas kemauan sendiri dan tanpa paksaan dari pihak mana pun, yang akan berlaku efektif terhitung sejak tanggal **${effectiveLabel}** (hari terakhir bekerja).`;

  y = drawRichParagraph(doc, {
    text: resignationText,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    align: 'justify',
    spaceAfterMm: 4.5,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  const handoverText =
    request.details.handoverNote?.trim() ||
    'Selama masa transisi hingga hari terakhir bekerja, saya berkomitmen untuk menyelesaikan seluruh tanggung jawab pekerjaan serta melaksanakan proses serah terima tugas dan aset perusahaan dengan sebaik-baiknya.';
  y = drawRichParagraph(doc, {
    text: handoverText,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    align: 'justify',
    spaceAfterMm: 4.5,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  const gratitudeText =
    request.details.gratitudeNote?.trim() ||
    `Saya mengucapkan terima kasih yang sebesar-besarnya atas kesempatan, bimbingan, serta kerja sama yang telah diberikan selama saya bekerja di ${companyDisplay}. Saya juga memohon maaf yang tulus apabila selama menjalankan tugas terdapat kesalahan maupun kekurangan, baik yang disengaja maupun tidak disengaja.`;
  y = drawRichParagraph(doc, {
    text: gratitudeText,
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    align: 'justify',
    spaceAfterMm: 4.5,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  y = drawRichParagraph(doc, {
    text: 'Demikian surat pengunduran diri ini saya buat dengan sebenar-benarnya. Atas perhatian dan pengertiannya, saya ucapkan terima kasih.',
    x: leftX,
    y,
    maxWidthMm: width,
    fontSize: bodyFont,
    lineHeightMm: lineH,
    align: 'justify',
    spaceAfterMm: 8,
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  // Signature block using official Rp 10.000 meterai height (SIGNATURE_LINE_GAP_MM)
  const columns = sigLayout.columns;
  const effectiveSigAlign: SignatureCityDateAlignment = dateAlign;

  const colCount = Math.max(1, columns.length);
  const colW = width / colCount;
  const gapMm = SIGNATURE_LINE_GAP_MM; // 26 mm balanced height (room for signature/meterai without excess gap)
  const hasRoleTitles = columns.some((c) => Boolean(c.roleTitle?.trim()));
  y = ensurePdfPageSpace(doc, y, gapMm + (hasRoleTitles ? 10 : 6), {
    bottomLimitMm: bottomLimit,
    onNewPage,
  });

  const sigRows = chunkSignatureRows(columns);
  let rowY = y;
  let bottomSigY = rowY;
  sigRows.forEach((rowColumns, rowIdx) => {
    if (rowIdx > 0) {
      rowY = bottomSigY + 8;
    }
    const rowCount = Math.max(1, rowColumns.length);
    rowColumns.forEach((col, idx) => {
      const geom = resolveBorderlessSignatureColumnGeometry({
        leftX,
        rightX,
        colCount: rowCount,
        colIndex: idx,
        alignment: effectiveSigAlign,
        wrapInsetMm: rowCount === 1 ? 0 : 4,
      });
      const anchorX = geom.anchorX;
      const textAlign = effectiveSigAlign;

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(bodyFont);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(toPdfSafeText(col.header), anchorX, rowY, { align: textAlign });

      const nameY = rowY + gapMm;
      const signerLabel = col.signerName?.trim() || '( ................................. )';
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.text(toPdfSafeText(signerLabel), anchorX, nameY, { align: textAlign });

      let nextY = nameY + 4.8;
      if (col.roleTitle?.trim()) {
        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(9.5);
        doc.text(toPdfSafeText(col.roleTitle.trim()), anchorX, nextY, { align: textAlign });
        nextY += 4.5;
      }
      bottomSigY = Math.max(bottomSigY, nextY);
    });
  });

  const resTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: resTembusan,
    leftX,
    startY: bottomSigY + 12,
    maxWidthMm: width,
    bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
    newPageTopY: OFFICIAL_DOC_MARGIN_TOP_MM,
  });

  return {
    bytes: new Uint8Array(doc.output('arraybuffer')),
    filename: makePdfFilename(request),
    pageCount: doc.getNumberOfPages(),
    title: `Surat Pengunduran Diri - ${empName}`,
  };
}

// ---------------------------------------------------------------------------
// Dispatcher for all Dokumen Umum categories
// ---------------------------------------------------------------------------
export function buildUmumSubmissionPdf(
  payload: SubmissionDocumentPdfPayload,
): GeneratedHrgaPdfResult | null {
  const {
    request,
    companyName,
    subtypeLabel,
    supervisorName,
    supervisorPosition,
    employeeRecord,
  } = payload;
  const fallbackSupervisorName = supervisorName?.trim() || undefined;
  const fallbackSupervisorPosition =
    supervisorPosition?.trim() ||
    employeeRecord?.directSupervisorPosition?.trim() ||
    resolveDefaultSupervisorPosition(request.employee.position) ||
    undefined;

  switch (request.category) {
    case 'permohonan-cuti':
      return buildPermohonanCutiPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
        payload.workWeek,
        payload.holidays,
      );
    case 'izin-masuk-terlambat':
      return buildIzinMasukTerlambatPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
      );
    case 'izin-keluar':
      return buildIzinKeluarPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
      );
    case 'izin-sakit':
      return buildIzinSakitPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
      );
    case 'izin-tidak-masuk-kerja':
      return buildIzinTidakMasukKerjaPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
        payload.workWeek,
        payload.holidays,
      );
    case 'pengajuan-tali-asih':
      return buildPengajuanTaliAsihPdf(request, companyName);
    case 'lupa-absen':
      return buildLupaAbsenPdf(request, companyName);
    case 'dispensasi-karyawan':
      return buildDispensasiAbsensiPdf(
        request,
        companyName,
        subtypeLabel,
        employeeRecord,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
        payload.employees,
        payload.jobRoles,
      );
    case 'surat-perintah':
      return buildSuratPerintahPdf(request, companyName);
    case 'permohonan-tenaga-kerja':
      return buildPermohonanTenagaKerjaPdf(request, companyName);
    case 'mutasi-demosi':
      return buildMutasiDemosiPdf(request, companyName);
    case 'surat-peringatan':
      return buildSuratPeringatanPdf(
        request,
        companyName,
        fallbackSupervisorName,
        fallbackSupervisorPosition,
      );
    case 'surat-pengunduran-diri':
      return buildSuratPengunduranDiriPdf(request, companyName, employeeRecord);
    default:
      return null;
  }
}
