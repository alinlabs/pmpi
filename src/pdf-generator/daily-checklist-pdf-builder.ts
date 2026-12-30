import { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import {
  formatDailyChecklistRangeLabel,
  getDaysInDateRange,
  MAX_DAILY_CHECKLIST_RANGE_DAYS,
  mergeDailyChecklistTasksForRange,
  resolveChecklistDateRange,
  resolveDailyChecklistPdfOrientation,
  resolveTaskCheckedDatesForRange,
  type DailyChecklistResolvedOrientation,
} from '../features/documents/daily-checklist';
import { resolveCombinedSignatureColumns } from '../features/documents/document-signature-config';
import { resolveEffectiveTembusanLines } from '../features/documents/document-tembusan';
import {
  PMPI_OFFICIAL_ENTITY,
  resolveDocumentIssueCity,
  resolveHrgaEmployeeIdentity,
} from '../features/documents/hrga-legal-helpers';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import { formatDateOnlyId } from '../lib/date-only';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY, registerCambriaFonts } from './fonts/register-cambria';
import type { GeneratedHrgaPdfResult } from './hrga-pdf-builders';
import {
  PDF_HEADER_CONTENT_GAP_MM,
  PDF_HEADER_TITLE_GAP_MM,
  drawConfiguredFooterRule,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
} from './pdf-chrome-options';
import { buildSubmissionPdfFilename } from './pdf-filename';
import {
  A4_LAYOUT,
  chunkSignatureRows,
  getLastAutoTableY,
  PDF_COLORS,
  resolveBorderlessSignatureColumnGeometry,
  SIGNATURE_LINE_GAP_MM,
  toPdfSafeText,
} from './pdf-layout';
import { drawDocumentTembusanPdf } from './tembusan-pdf-helper';

export const DAILY_CHECKLIST_FORM_CODE = 'PMPI-HRD-FRM-01-014';

interface ChecklistPageLayout {
  orientation: DailyChecklistResolvedOrientation;
  widthMm: number;
  heightMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  marginTopMm: number;
  marginBottomMm: number;
  contentWidthMm: number;
  centerX: number;
  footerYMm: number;
}

const PORTRAIT_A4: ChecklistPageLayout = {
  orientation: 'portrait',
  widthMm: A4_LAYOUT.widthMm,
  heightMm: A4_LAYOUT.heightMm,
  marginLeftMm: A4_LAYOUT.marginLeftMm,
  marginRightMm: A4_LAYOUT.marginRightMm,
  marginTopMm: 12,
  marginBottomMm: A4_LAYOUT.marginBottomMm,
  contentWidthMm: A4_LAYOUT.contentWidthMm,
  centerX: A4_LAYOUT.widthMm / 2,
  footerYMm: A4_LAYOUT.footerYMm,
};

const LANDSCAPE_A4: ChecklistPageLayout = {
  orientation: 'landscape',
  widthMm: 297,
  heightMm: 210,
  marginLeftMm: 12,
  marginRightMm: 12,
  marginTopMm: 10,
  marginBottomMm: 14,
  contentWidthMm: 273,
  centerX: 148.5,
  footerYMm: 202,
};

const PDF_PALETTE = {
  headerBlue: [29, 78, 216] as [number, number, number], // #1D4ED8
  headerBlueSub: [37, 99, 235] as [number, number, number], // #2563EB
  headerBlueToday: [30, 58, 138] as [number, number, number], // #1E3A8A
  headerBlueLine: [30, 64, 175] as [number, number, number], // #1E40AF
  checkedFill: [239, 246, 255] as [number, number, number], // #EFF6FF
  nonWorkingFill: [241, 245, 249] as [number, number, number], // #F1F5F9
  summaryFill: [248, 250, 252] as [number, number, number], // #F8FAFC
  border: [148, 163, 184] as [number, number, number], // #94A3B8
  checkStroke: [29, 78, 216] as [number, number, number], // #1D4ED8
} as const;

interface ChecklistTableGeometry {
  noColW: number;
  taskColW: number;
  dayColW: number;
  useShortWeekday: boolean;
  weekdayFontSize: number;
  dayNumFontSize: number;
  taskFontSize: number;
  bodyMinCellHeight: number;
}

function resolveChecklistTableGeometry(
  layout: ChecklistPageLayout,
  dayCount: number,
  taskCount: number,
  hasNotes: boolean,
): ChecklistTableGeometry {
  const safeDays = Math.max(1, dayCount);
  const isPortrait = layout.orientation === 'portrait';

  const noColW = isPortrait && safeDays > 24 ? 6.5 : 8.0;
  const minTaskColW = isPortrait
    ? safeDays <= 22
      ? 58
      : safeDays <= 35
        ? 48
        : 40
    : safeDays <= 40
      ? 76
      : 64;
  const maxDayColW = isPortrait
    ? safeDays <= 4
      ? 16.0
      : safeDays <= 8
        ? 13.5
        : 11.5
    : safeDays <= 10
      ? 14.0
      : 11.5;

  const maxDayAreaW = Math.max(safeDays * 3.0, layout.contentWidthMm - noColW - minTaskColW);
  const totalDayW = Math.min(maxDayAreaW, safeDays * maxDayColW);
  const taskColW = Math.max(minTaskColW, layout.contentWidthMm - noColW - totalDayW);
  const dayColW = (layout.contentWidthMm - noColW - taskColW) / safeDays;

  const useShortWeekday = dayColW >= 10.2;
  const weekdayFontSize = useShortWeekday ? 6.0 : dayColW >= 5.2 ? 5.5 : 4.5;
  const dayNumFontSize =
    dayColW >= 10.2
      ? 7.2
      : dayColW >= 7.2
        ? 6.4
        : dayColW >= 5.2
          ? 5.8
          : dayColW >= 4.0
            ? 4.9
            : 4.1;
  const taskFontSize = isPortrait && safeDays <= 14 ? 8.3 : 7.8;

  const bodyMinCellHeight = isPortrait
    ? taskCount <= 9
      ? hasNotes
        ? 11.2
        : 12.8
      : taskCount <= 14
        ? hasNotes
          ? 9.4
          : 10.8
        : taskCount <= 20
          ? 8.0
          : 7.0
    : taskCount <= 9
      ? hasNotes
        ? 9.0
        : 10.5
      : taskCount <= 12
        ? 8.5
        : 7.0;

  return {
    noColW,
    taskColW,
    dayColW,
    useShortWeekday,
    weekdayFontSize,
    dayNumFontSize,
    taskFontSize,
    bodyMinCellHeight,
  };
}

function drawCheckmarkInCell(
  doc: jsPDF,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
): void {
  const cx = cellX + cellW / 2;
  const cy = cellY + cellH / 2;
  const w = Math.min(3.4, cellW * 0.48);
  const h = Math.min(3.0, cellH * 0.34);
  doc.setDrawColor(...PDF_PALETTE.checkStroke);
  doc.setLineWidth(cellW < 5.0 ? 0.38 : 0.52);
  doc.line(cx - w * 0.48, cy + h * 0.05, cx - w * 0.1, cy + h * 0.46);
  doc.line(cx - w * 0.1, cy + h * 0.46, cx + w * 0.52, cy - h * 0.45);
}

interface HeaderParams {
  companyName: string;
  documentNumber: string;
  requestDate: string;
  periodLabel: string;
  workWeekSummary: string;
}

function drawChecklistHeader(
  doc: jsPDF,
  layout: ChecklistPageLayout,
  params: HeaderParams,
): number {
  const { marginLeftMm, marginRightMm, widthMm, centerX, marginTopMm } = layout;
  const rightX = widthMm - marginRightMm;
  const topY = marginTopMm;
  const dateLabel = params.requestDate ? formatDateOnlyId(params.requestDate) : '—';

  const chrome = getActivePdfChromeOptions();

  if (layout.orientation === 'portrait') {
    const logoW = 34;
    const logoH = logoW / (640 / 136);
    if (chrome.showHeaderKop) {
      doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', marginLeftMm, topY, logoW, logoH);

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.1);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      doc.text(
        toPdfSafeText(`${params.companyName} · Divisi HRGA`),
        marginLeftMm,
        topY + logoH + 3.0,
      );
    }

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(`No. Form: ${DAILY_CHECKLIST_FORM_CODE}`), rightX, topY + 2.6, {
      align: 'right',
    });

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.1);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(`Ref Lokal: ${params.documentNumber}`), rightX, topY + 6.0, {
      align: 'right',
    });
    doc.text(toPdfSafeText(`Tgl Dokumen: ${dateLabel}`), rightX, topY + 9.4, {
      align: 'right',
    });

    const ruleY = topY + Math.max(logoH + 4.8, 12.2);
    drawConfiguredHeaderRule(doc, marginLeftMm, ruleY, rightX, {
      primaryColor: PDF_COLORS.inkBlack,
      secondaryColor: PDF_PALETTE.headerBlue,
      primaryWidth: 0.5,
      secondaryWidth: 0.22,
      gapMm: 0.9,
    });

    let y = ruleY + PDF_HEADER_TITLE_GAP_MM;
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(12.6);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('CHECKLIST DAILY OPERASIONAL HRD', centerX, y, { align: 'center' });

    y += 4.2;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(
      toPdfSafeText(`Periode: ${params.periodLabel} · ${params.workWeekSummary}`),
      centerX,
      y,
      { align: 'center' },
    );

    return y + 4.6;
  }

  // Landscape compact 3-column header
  const logoW = 36;
  const logoH = logoW / (640 / 136);
  if (chrome.showHeaderKop) {
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', marginLeftMm, topY, logoW, logoH);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(
      toPdfSafeText(`${params.companyName} · Divisi HRGA`),
      marginLeftMm,
      topY + logoH + 3.2,
    );
  }

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('CHECKLIST DAILY OPERASIONAL HRD', centerX, topY + 4.4, { align: 'center' });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(`Periode: ${params.periodLabel} · ${params.workWeekSummary}`),
    centerX,
    topY + 9.0,
    { align: 'center' },
  );

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(`No. Form: ${DAILY_CHECKLIST_FORM_CODE}`), rightX, topY + 2.8, {
    align: 'right',
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.3);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(`Ref Lokal: ${params.documentNumber}`), rightX, topY + 6.4, {
    align: 'right',
  });
  doc.text(toPdfSafeText(`Tgl Dokumen: ${dateLabel}`), rightX, topY + 10.0, {
    align: 'right',
  });

  const ruleY = topY + Math.max(logoH + 5.2, 12.6);
  drawConfiguredHeaderRule(doc, marginLeftMm, ruleY, rightX, {
    primaryColor: PDF_COLORS.inkBlack,
    primaryWidth: 0.45,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  return ruleY + PDF_HEADER_CONTENT_GAP_MM;
}

function drawChecklistSignatureSection(
  doc: jsPDF,
  layout: ChecklistPageLayout,
  params: HeaderParams & {
    startY: number;
    request: SubmissionRequest;
    picName: string;
    picPosition: string;
    repName: string;
    repTitle: string;
    cityDateLine: string;
  },
): number {
  const { marginLeftMm, marginRightMm, widthMm, heightMm, contentWidthMm } = layout;
  const maxY = heightMm - layout.marginBottomMm - 4;
  const isPortrait = layout.orientation === 'portrait';
  const neededH = (isPortrait ? 5.6 : 4.8) + SIGNATURE_LINE_GAP_MM + 12;

  let y = params.startY;
  if (y + neededH > maxY) {
    doc.addPage('a4', layout.orientation);
    y = drawChecklistHeader(doc, layout, params) + 2;
  }

  const { columns, cityDateAlignment } = resolveCombinedSignatureColumns({
    category: 'checklist-daily',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Dilaksanakan Oleh (PIC HRD),',
        roleTitle: params.picPosition || 'HRD Staff',
        signerName: params.picName,
      },
    ],
    signatureConfig: params.request.signatureConfig,
    ackFallbackName: params.repName,
    ackFallbackTitle: params.repTitle,
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(isPortrait ? 8.6 : 8.2);
  doc.setTextColor(...PDF_COLORS.inkBlack);

  if (cityDateAlignment === 'right') {
    doc.text(toPdfSafeText(params.cityDateLine), widthMm - marginRightMm, y, {
      align: 'right',
    });
  } else if (cityDateAlignment === 'center') {
    doc.text(toPdfSafeText(params.cityDateLine), layout.centerX, y, {
      align: 'center',
    });
  } else {
    doc.text(toPdfSafeText(params.cityDateLine), marginLeftMm, y, { align: 'left' });
  }

  const rows = chunkSignatureRows(columns);
  const sigRightX = widthMm - marginRightMm;
  let labelY = y + (isPortrait ? 5.6 : 4.8);
  let lowestY = labelY + SIGNATURE_LINE_GAP_MM + 6;

  rows.forEach((rowColumns, rowIdx) => {
    if (rowIdx > 0) {
      labelY = lowestY + 6;
    }
    const colCount = Math.max(1, rowColumns.length);
    const signLineY = labelY + SIGNATURE_LINE_GAP_MM;
    const labelFontSize = isPortrait && colCount >= 3 ? 7.6 : isPortrait ? 8.2 : 8.0;
    const nameFontSize = isPortrait && colCount >= 3 ? 7.8 : isPortrait ? 8.4 : 8.0;
    const roleFontSize = isPortrait && colCount >= 3 ? 7.0 : isPortrait ? 7.6 : 7.4;

    rowColumns.forEach((col, idx) => {
      const { anchorX: ax, maxTextWidthMm: maxColTextW } =
        resolveBorderlessSignatureColumnGeometry({
          leftX: marginLeftMm,
          rightX: sigRightX,
          colCount,
          colIndex: idx,
          alignment: cityDateAlignment,
          wrapInsetMm: colCount === 1 ? 0 : 4,
        });
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(labelFontSize);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(toPdfSafeText(col.header), ax, labelY, {
        align: cityDateAlignment,
        maxWidth: maxColTextW,
      });

      const nameText = col.signerName?.trim() || '________________________';
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(nameFontSize);
      const wrappedName = doc.splitTextToSize(toPdfSafeText(nameText), maxColTextW) as string[];
      doc.text(wrappedName, ax, signLineY, { align: cityDateAlignment });
      const afterNameY = signLineY + wrappedName.length * 3.6;

      if (col.roleTitle?.trim()) {
        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(roleFontSize);
        doc.setTextColor(...PDF_COLORS.inkSecondary);
        const wrappedRole = doc.splitTextToSize(
          toPdfSafeText(col.roleTitle.trim()),
          maxColTextW,
        ) as string[];
        doc.text(wrappedRole, ax, afterNameY + 0.2, { align: cityDateAlignment });
        lowestY = Math.max(lowestY, afterNameY + wrappedRole.length * 3.4 + 2);
      } else {
        lowestY = Math.max(lowestY, afterNameY + 2);
      }
    });
  });

  return lowestY;
}

function stampChecklistFooters(
  doc: jsPDF,
  layout: ChecklistPageLayout,
  documentNumber: string,
): void {
  const chrome = getActivePdfChromeOptions();
  const totalPages = doc.getNumberOfPages();
  const { marginLeftMm, marginRightMm, widthMm, footerYMm } = layout;
  const rightX = widthMm - marginRightMm;

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    drawConfiguredFooterRule(doc, marginLeftMm, footerYMm - 3.2, rightX, PDF_COLORS.border, 0.25);

    if (chrome.showFooter) {
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.0);
      doc.setTextColor(...PDF_COLORS.inkMuted);
      doc.text(
        toPdfSafeText(`${DAILY_CHECKLIST_FORM_CODE} · ${documentNumber}`),
        marginLeftMm,
        footerYMm,
      );
      doc.text(toPdfSafeText(`Halaman ${page} dari ${totalPages}`), rightX, footerYMm, {
        align: 'right',
      });
    }
  }
}

export function buildDailyChecklistPdf(
  request: Extract<SubmissionRequest, { category: 'checklist-daily' }>,
  companyName: string,
  options?: {
    employeeRecord?: EmployeeRecord | null;
    workWeek?: readonly number[];
    holidays?: readonly string[];
    workWeekSummary?: string;
  },
): GeneratedHrgaPdfResult {
  const range = resolveChecklistDateRange({
    startDate: request.details.startDate,
    endDate: request.details.endDate,
    periodMonth: request.details.periodMonth,
    requestDate: request.requestDate,
  });
  const rawWorkWeek = options?.workWeek ?? [1, 2, 3, 4, 5, 6];
  const workWeek = rawWorkWeek.includes(6) ? rawWorkWeek : [...rawWorkWeek, 6];
  const holidays = options?.holidays ?? [];
  const includeSunday = request.details.includeSunday ?? true;
  const workWeekSummary = includeSunday
    ? 'Senin – Minggu (Minggu Dicetak)'
    : 'Senin – Sabtu (Minggu Tidak Dicetak)';

  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: request.details.employeeSnapshot,
    employeeRecord: options?.employeeRecord,
  });

  const periodLabel = formatDailyChecklistRangeLabel(range.startDate, range.endDate);
  const shortPeriodLabel = formatDailyChecklistRangeLabel(range.startDate, range.endDate, true);
  const days = getDaysInDateRange(
    range.startDate,
    range.endDate,
    workWeek,
    holidays,
    MAX_DAILY_CHECKLIST_RANGE_DAYS,
    includeSunday,
  );
  const tasks = mergeDailyChecklistTasksForRange(
    request.details.tasks,
    range.startDate,
    range.endDate,
  );

  const orientationDecision = resolveDailyChecklistPdfOrientation({
    setting: request.details.pdfOrientation,
    dayCount: days.length,
    tasks,
  });
  const layout = orientationDecision.resolved === 'portrait' ? PORTRAIT_A4 : LANDSCAPE_A4;

  const doc = new jsPDF({
    orientation: layout.orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  registerCambriaFonts(doc);
  doc.setLineHeightFactor(1.22);
  doc.setProperties({
    title: `Checklist Daily HRD - ${periodLabel}`,
    subject: `Checklist Daily Operasional HRD (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  const headerParams: HeaderParams = {
    companyName,
    documentNumber: request.documentNumber,
    requestDate: request.requestDate,
    periodLabel,
    workWeekSummary,
  };

  let y = drawChecklistHeader(doc, layout, headerParams);

  const picName = formatContractPersonName(identity.fullName) || '—';
  const picPos = identity.position || 'HRD';
  const repName =
    formatContractPersonName(request.details.representativeName ?? '') ||
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName;
  const repTitle =
    request.details.representativeTitle?.trim() ||
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const trimmedNotes = request.details.notes?.trim() ?? '';
  const geometry = resolveChecklistTableGeometry(
    layout,
    days.length,
    tasks.length,
    Boolean(trimmedNotes),
  );

  const taskHeaderText =
    geometry.taskColW >= 62
      ? `Pekerjaan Harian HRD (${shortPeriodLabel})`
      : 'Pekerjaan Harian HRD';

  const weekdayHeadRow: RowInput = [
    { content: 'No', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
    {
      content: toPdfSafeText(taskHeaderText),
      rowSpan: 2,
      styles: {
        halign: 'left',
        valign: 'middle',
        cellPadding: { top: 2.0, right: 2.0, bottom: 2.0, left: 2.2 },
      },
    },
    ...days.map((d) => ({
      content: geometry.useShortWeekday ? d.weekdayShort : d.weekdayInitial,
      styles: {
        halign: 'center' as const,
        valign: 'middle' as const,
        fontSize: geometry.weekdayFontSize,
        fillColor: !d.isWorkingDay ? PDF_PALETTE.headerBlueSub : PDF_PALETTE.headerBlue,
        cellPadding: { top: 1.0, right: 0.2, bottom: 0.4, left: 0.2 },
      },
    })),
  ];

  const dayNumHeadRow: RowInput = days.map((d) => ({
    content: String(d.day),
    styles: {
      halign: 'center' as const,
      valign: 'middle' as const,
      fontSize: geometry.dayNumFontSize,
      fontStyle: 'bold' as const,
      fillColor: !d.isWorkingDay ? PDF_PALETTE.headerBlueSub : PDF_PALETTE.headerBlue,
      cellPadding: { top: 0.4, right: 0.2, bottom: 1.0, left: 0.2 },
    },
  }));

  const taskCheckedDateSets = tasks.map(
    (task) => new Set(resolveTaskCheckedDatesForRange(task, days)),
  );

  const bodyRows: RowInput[] = tasks.map((task, idx) => {
    const checkedSet = taskCheckedDateSets[idx] ?? new Set<string>();
    const taskLabel = task.note?.trim()
      ? `${task.label}\nCatatan: ${task.note.trim()}`
      : task.label;

    return [
      {
        content: String(idx + 1),
        styles: {
          halign: 'center',
          valign: 'middle',
          minCellHeight: geometry.bodyMinCellHeight,
        },
      },
      {
        content: toPdfSafeText(taskLabel),
        styles: {
          halign: 'left',
          valign: 'middle',
          fontSize: geometry.taskFontSize,
          minCellHeight: geometry.bodyMinCellHeight,
          cellPadding: { top: 2.0, right: 2.0, bottom: 2.0, left: 2.2 },
        },
      },
      ...days.map((d) => ({
        content: '',
        styles: {
          halign: 'center' as const,
          valign: 'middle' as const,
          minCellHeight: geometry.bodyMinCellHeight,
          fillColor: checkedSet.has(d.dateIso)
            ? PDF_PALETTE.checkedFill
            : !d.isWorkingDay
              ? PDF_PALETTE.nonWorkingFill
              : PDF_COLORS.white,
        },
      })),
    ];
  });

  const columnStyles: Record<number, { cellWidth: number }> = {
    0: { cellWidth: geometry.noColW },
    1: { cellWidth: geometry.taskColW },
  };
  for (let i = 0; i < days.length; i += 1) {
    columnStyles[2 + i] = { cellWidth: geometry.dayColW };
  }

  autoTable(doc, {
    startY: y,
    margin: {
      top: layout.marginTopMm,
      right: layout.marginRightMm,
      bottom: layout.marginBottomMm + 4,
      left: layout.marginLeftMm,
    },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: layout.orientation === 'portrait' ? 7.8 : 7.4,
      cellPadding: { top: 2.0, right: 0.6, bottom: 2.0, left: 0.6 },
      lineColor: PDF_PALETTE.border,
      lineWidth: 0.18,
      textColor: PDF_COLORS.inkBlack,
      overflow: 'linebreak',
    },
    headStyles: {
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: layout.orientation === 'portrait' ? 7.6 : 7.2,
      fillColor: PDF_PALETTE.headerBlue,
      textColor: PDF_COLORS.white,
      lineColor: PDF_PALETTE.headerBlueLine,
      lineWidth: 0.2,
    },
    columnStyles,
    head: [weekdayHeadRow, dayNumHeadRow],
    body: bodyRows,
    didDrawCell: (data) => {
      if (data.section !== 'body') return;
      if (data.row.index >= tasks.length) return;
      const colOffset = data.column.index - 2;
      if (colOffset < 0 || colOffset >= days.length) return;
      const checkedSet = taskCheckedDateSets[data.row.index];
      const dayInfo = days[colOffset];
      if (!checkedSet || !dayInfo) return;
      if (checkedSet.has(dayInfo.dateIso)) {
        drawCheckmarkInCell(
          doc,
          data.cell.x,
          data.cell.y,
          data.cell.width,
          data.cell.height,
        );
      }
    },
  });

  y = getLastAutoTableY(doc, y + 40) + (layout.orientation === 'portrait' ? 4.2 : 3.2);

  // Legend (wrapped cleanly to content width)
  const legendText = includeSunday
    ? 'Keterangan: Hari Minggu (libur) ikut dicetak. Kolom abu-abu menandakan hari Minggu / libur perusahaan; tanda centang menandakan aktivitas telah dilaksanakan.'
    : 'Keterangan: Hari Minggu tidak dicetak (hari Sabtu tetap aktif). Kolom abu-abu menandakan libur perusahaan; tanda centang menandakan aktivitas telah dilaksanakan.';
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(layout.orientation === 'portrait' ? 7.5 : 7.1);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  const wrappedLegend = doc.splitTextToSize(
    toPdfSafeText(legendText),
    layout.contentWidthMm,
  ) as string[];
  for (const line of wrappedLegend) {
    if (y + 3.8 > layout.heightMm - layout.marginBottomMm - 4) {
      doc.addPage('a4', layout.orientation);
      y = drawChecklistHeader(doc, layout, headerParams);
      doc.setFont(PDF_FONT_FAMILY, 'italic');
      doc.setFontSize(layout.orientation === 'portrait' ? 7.5 : 7.1);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
    }
    doc.text(line, layout.marginLeftMm, y);
    y += 3.5;
  }
  y += 1.6;

  if (trimmedNotes) {
    if (y + 9 > layout.heightMm - layout.marginBottomMm - 4) {
      doc.addPage('a4', layout.orientation);
      y = drawChecklistHeader(doc, layout, headerParams);
    }
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(layout.orientation === 'portrait' ? 8.2 : 7.8);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Catatan & Evaluasi HRD:', layout.marginLeftMm, y);
    y += 3.8;

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(layout.orientation === 'portrait' ? 8.0 : 7.6);
    const wrapped = doc.splitTextToSize(
      toPdfSafeText(trimmedNotes),
      layout.contentWidthMm,
    ) as string[];
    for (const line of wrapped) {
      if (y + 3.8 > layout.heightMm - layout.marginBottomMm - 4) {
        doc.addPage('a4', layout.orientation);
        y = drawChecklistHeader(doc, layout, {
          ...headerParams,
          requestDate: paramsDateOrEmpty(request.requestDate),
        });
        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(layout.orientation === 'portrait' ? 8.0 : 7.6);
        doc.setTextColor(...PDF_COLORS.inkBlack);
      }
      doc.text(line, layout.marginLeftMm, y);
      y += 3.7;
    }
    y += 2.2;
  }

  const issueCity = resolveDocumentIssueCity(request.issueCity);
  const cityDateLine = `${issueCity}, ${formatDateOnlyId(request.requestDate)}`;
  y = drawChecklistSignatureSection(doc, layout, {
    ...headerParams,
    startY: y + (layout.orientation === 'portrait' ? 4.5 : 2.0),
    request,
    picName,
    picPosition: picPos,
    repName,
    repTitle,
    cityDateLine,
  });

  const tembusanLines = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  if (tembusanLines.length > 0) {
    drawDocumentTembusanPdf(doc, {
      lines: tembusanLines,
      leftX: layout.marginLeftMm,
      startY: y + 2.5,
      maxWidthMm: layout.contentWidthMm,
      bottomLimitMm: layout.heightMm - layout.marginBottomMm,
      newPageTopY: layout.marginTopMm + 6,
      fontSize: 8.2,
      lineHeightMm: 3.8,
    });
  }

  stampChecklistFooters(doc, layout, request.documentNumber);

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: buildSubmissionPdfFilename({ request }),
    pageCount: doc.getNumberOfPages(),
    title: `Checklist Daily HRD - ${periodLabel}`,
  };
}

function paramsDateOrEmpty(value?: string): string {
  return value?.trim() ?? '';
}
