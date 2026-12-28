import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import {
  calculateDailyReportSummary,
  formatDailyReportPeriodLabel,
  formatDailyReportStatusLabel,
  isDailyReportPeriodMode,
  mergeDailyReportEntries,
  type DailyReportEntry,
  type DailyReportItemStatus,
  type DailyReportSummary,
} from '../features/documents/daily-report';
import { resolveCombinedSignatureColumns } from '../features/documents/document-signature-config';
import { resolveEffectiveTembusanLines } from '../features/documents/document-tembusan';
import {
  PMPI_OFFICIAL_ENTITY,
  resolveDocumentIssueCity,
  resolveHrgaEmployeeIdentity,
} from '../features/documents/hrga-legal-helpers';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import { formatDateOnlyId, isValidDateOnly } from '../lib/date-only';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import type { GeneratedHrgaPdfResult } from './hrga-pdf-builders';
import { buildSubmissionPdfFilename } from './pdf-filename';
import {
  A4_LAYOUT,
  chunkSignatureRows,
  createA4PdfDoc,
  ensurePdfPageSpace,
  getLastAutoTableY,
  OFFICIAL_DOC_BOTTOM_LIMIT_MM,
  OFFICIAL_DOC_MARGIN_BOTTOM_MM,
  OFFICIAL_DOC_MARGIN_TOP_MM,
  PDF_COLORS,
  resolveBorderlessSignatureColumnGeometry,
  SIGNATURE_LINE_GAP_MM,
  toPdfSafeText,
} from './pdf-layout';
import { drawDocumentTembusanPdf } from './tembusan-pdf-helper';

export const DAILY_REPORT_FORM_CODE = 'PMPI-HRD-FRM-01-016';

const PALETTE = {
  blue: [29, 78, 216] as [number, number, number],
  blueLine: [30, 64, 175] as [number, number, number],
  blueSoft: [239, 246, 255] as [number, number, number],
  blueBorder: [147, 197, 253] as [number, number, number],
  blueTrack: [219, 234, 254] as [number, number, number],
  labelBg: [248, 250, 252] as [number, number, number],
  border: [203, 213, 225] as [number, number, number],
  emeraldBg: [236, 253, 245] as [number, number, number],
  emeraldBorder: [167, 243, 208] as [number, number, number],
  emeraldInk: [6, 95, 70] as [number, number, number],
  amberBg: [255, 251, 235] as [number, number, number],
  amberBorder: [253, 230, 138] as [number, number, number],
  amberInk: [146, 64, 14] as [number, number, number],
  slateBg: [241, 245, 249] as [number, number, number],
  slateBorder: [203, 213, 225] as [number, number, number],
  slateInk: [51, 65, 85] as [number, number, number],
  naBg: [248, 250, 252] as [number, number, number],
  naInk: [100, 116, 139] as [number, number, number],
} as const;

const CONTENT_LEFT = A4_LAYOUT.marginLeftMm;
const CONTENT_RIGHT = A4_LAYOUT.widthMm - A4_LAYOUT.marginRightMm;
const CONTENT_WIDTH = A4_LAYOUT.contentWidthMm;
const CENTER_X = A4_LAYOUT.widthMm / 2;
const BOTTOM_LIMIT = OFFICIAL_DOC_BOTTOM_LIMIT_MM;
const CONTINUATION_TOP_Y = OFFICIAL_DOC_MARGIN_TOP_MM;

function safeFormatDate(value?: string | null): string {
  const trimmed = value?.trim() ?? '';
  if (!trimmed || !isValidDateOnly(trimmed)) return '—';
  return formatDateOnlyId(trimmed);
}

function resolveStatusColors(status: DailyReportItemStatus): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  switch (status) {
    case 'SELESAI':
      return { fill: PALETTE.emeraldBg, text: PALETTE.emeraldInk };
    case 'PROSES':
      return { fill: PALETTE.amberBg, text: PALETTE.amberInk };
    case 'TIDAK_RELEVAN':
      return { fill: PALETTE.naBg, text: PALETTE.naInk };
    case 'BELUM':
    default:
      return { fill: PALETTE.slateBg, text: PALETTE.slateInk };
  }
}

function drawFirstPageHeader(
  doc: jsPDF,
  params: {
    companyName: string;
    documentNumber: string;
    requestDate: string;
    periodLabel: string;
    isPeriodMode: boolean;
  },
): number {
  const topY = 12;
  const logoW = 34;
  const logoH = logoW / (640 / 136);
  doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', CONTENT_LEFT, topY, logoW, logoH);

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(`${params.companyName} · Divisi HRGA`),
    CONTENT_LEFT,
    topY + logoH + 3.0,
  );

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(`No. Form: ${DAILY_REPORT_FORM_CODE}`), CONTENT_RIGHT, topY + 2.6, {
    align: 'right',
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.1);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(`Ref Lokal: ${params.documentNumber}`), CONTENT_RIGHT, topY + 6.0, {
    align: 'right',
  });
  doc.text(
    toPdfSafeText(`Tgl Dokumen: ${safeFormatDate(params.requestDate)}`),
    CONTENT_RIGHT,
    topY + 9.4,
    { align: 'right' },
  );

  const ruleY = topY + Math.max(logoH + 4.8, 12.2);
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.5);
  doc.line(CONTENT_LEFT, ruleY, CONTENT_RIGHT, ruleY);
  doc.setDrawColor(...PALETTE.blue);
  doc.setLineWidth(0.22);
  doc.line(CONTENT_LEFT, ruleY + 0.9, CONTENT_RIGHT, ruleY + 0.9);

  let y = ruleY + 6.8;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('DAILY REPORT OPERASIONAL HRD', CENTER_X, y, { align: 'center' });

  y += 4.3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  const subtitlePrefix = params.isPeriodMode
    ? 'Laporan Penjabaran Aktivitas Periode'
    : 'Laporan Penjabaran Pelaksanaan Tugas Harian';
  doc.text(toPdfSafeText(`${subtitlePrefix} · ${params.periodLabel}`), CENTER_X, y, {
    align: 'center',
  });

  return y + 4.8;
}

function drawSectionHeading(
  doc: jsPDF,
  y: number,
  title: string,
  meta?: string,
): number {
  const nextY = ensurePdfPageSpace(doc, y, 14, {
    bottomLimitMm: BOTTOM_LIMIT,
    onNewPage: () => CONTINUATION_TOP_Y,
  });

  doc.setFillColor(...PALETTE.blue);
  doc.rect(CONTENT_LEFT, nextY - 3.3, 1.3, 4.1, 'F');

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(9.1);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(title), CONTENT_LEFT + 3.0, nextY);

  if (meta?.trim()) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.4);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(meta.trim()), CONTENT_RIGHT, nextY, { align: 'right' });
  }

  return nextY + 2.8;
}

function drawKpiStrip(doc: jsPDF, startY: number, summary: DailyReportSummary): number {
  const gap = 3.0;
  const boxCount = 5;
  const boxW = (CONTENT_WIDTH - gap * (boxCount - 1)) / boxCount;
  const boxH = 15.6;

  const cards: Array<{
    label: string;
    value: string;
    bg: [number, number, number];
    border: [number, number, number];
    ink: [number, number, number];
    progress?: number;
  }> = [
    {
      label: 'CAPAIAN',
      value: `${summary.completionPercent}%`,
      bg: PALETTE.blueSoft,
      border: PALETTE.blueBorder,
      ink: PALETTE.blue,
      progress: summary.completionPercent,
    },
    {
      label: 'SELESAI',
      value: String(summary.selesai),
      bg: PALETTE.emeraldBg,
      border: PALETTE.emeraldBorder,
      ink: PALETTE.emeraldInk,
    },
    {
      label: 'PROSES',
      value: String(summary.proses),
      bg: PALETTE.amberBg,
      border: PALETTE.amberBorder,
      ink: PALETTE.amberInk,
    },
    {
      label: 'BELUM',
      value: String(summary.belum),
      bg: PALETTE.slateBg,
      border: PALETTE.slateBorder,
      ink: PALETTE.slateInk,
    },
    {
      label: 'TERURAI',
      value: `${summary.withDetailCount}/${summary.total}`,
      bg: PALETTE.labelBg,
      border: PALETTE.slateBorder,
      ink: PDF_COLORS.ink,
    },
  ];

  cards.forEach((card, idx) => {
    const x = CONTENT_LEFT + idx * (boxW + gap);
    doc.setFillColor(...card.bg);
    doc.setDrawColor(...card.border);
    doc.setLineWidth(0.28);
    doc.roundedRect(x, startY, boxW, boxH, 1.4, 1.4, 'FD');

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...card.ink);
    doc.text(toPdfSafeText(card.label), x + boxW / 2, startY + 4.3, { align: 'center' });

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(11.6);
    doc.setTextColor(...card.ink);
    const valueY = typeof card.progress === 'number' ? startY + 10.6 : startY + 11.4;
    doc.text(toPdfSafeText(card.value), x + boxW / 2, valueY, { align: 'center' });

    if (typeof card.progress === 'number') {
      const trackPad = 3.6;
      const trackW = boxW - trackPad * 2;
      const trackY = startY + 12.6;
      doc.setFillColor(...PALETTE.blueTrack);
      doc.roundedRect(x + trackPad, trackY, trackW, 1.4, 0.7, 0.7, 'F');
      const fillW = Math.max(0, Math.min(trackW, (trackW * card.progress) / 100));
      if (fillW > 0.2) {
        doc.setFillColor(...PALETTE.blue);
        doc.roundedRect(x + trackPad, trackY, fillW, 1.4, 0.7, 0.7, 'F');
      }
    }
  });

  const captionY = startY + boxH + 3.6;
  const naPart = summary.tidakRelevan > 0 ? `, ${summary.tidakRelevan} N/A` : '';
  const obstaclePart =
    summary.withObstacleCount > 0 ? ` · ${summary.withObstacleCount} catatan kendala` : '';
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(
      `Total ${summary.total} aktivitas (${summary.activeTotal} aktif${naPart})${obstaclePart}.`,
    ),
    CONTENT_LEFT,
    captionY,
  );

  return captionY + 4.2;
}

function formatEntryDetailText(entry: DailyReportEntry): string {
  const lines: string[] = [];
  if (entry.detail?.trim()) {
    lines.push(`Penjabaran: ${entry.detail.trim()}`);
  }
  if (entry.output?.trim()) {
    lines.push(`Output / Hasil: ${entry.output.trim()}`);
  }
  if (entry.obstacle?.trim()) {
    lines.push(`Kendala: ${entry.obstacle.trim()}`);
  }
  if (entry.followUp?.trim()) {
    lines.push(`Tindak Lanjut: ${entry.followUp.trim()}`);
  }
  if (entry.evidenceNote?.trim()) {
    lines.push(`Bukti / Dok.: ${entry.evidenceNote.trim()}`);
  }
  return lines.length > 0 ? lines.join('\n') : '—';
}

function drawSignatureSection(
  doc: jsPDF,
  params: {
    startY: number;
    request: Extract<SubmissionRequest, { category: 'daily-report' }>;
    picName: string;
    picPosition: string;
    repName: string;
    repTitle: string;
    cityDateLine: string;
  },
): number {
  const neededH = 5.2 + SIGNATURE_LINE_GAP_MM + 10;
  const y = ensurePdfPageSpace(doc, params.startY, neededH, {
    bottomLimitMm: BOTTOM_LIMIT,
    onNewPage: () => CONTINUATION_TOP_Y + 2,
  });

  const { columns, cityDateAlignment } = resolveCombinedSignatureColumns({
    category: 'daily-report',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Dilaporkan Oleh (PIC HRD),',
        roleTitle: params.picPosition || 'HRD Staff',
        signerName: params.picName,
      },
    ],
    signatureConfig: params.request.signatureConfig,
    ackFallbackName: params.repName,
    ackFallbackTitle: params.repTitle,
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.4);
  doc.setTextColor(...PDF_COLORS.inkBlack);

  if (cityDateAlignment === 'right') {
    doc.text(toPdfSafeText(params.cityDateLine), CONTENT_RIGHT, y, { align: 'right' });
  } else if (cityDateAlignment === 'center') {
    doc.text(toPdfSafeText(params.cityDateLine), CENTER_X, y, { align: 'center' });
  } else {
    doc.text(toPdfSafeText(params.cityDateLine), CONTENT_LEFT, y, { align: 'left' });
  }

  const rows = chunkSignatureRows(columns);
  let labelY = y + 5.2;
  let maxBottomY = labelY + SIGNATURE_LINE_GAP_MM + 7;

  rows.forEach((rowColumns, rowIdx) => {
    if (rowIdx > 0) {
      labelY = maxBottomY + 6;
    }
    const signLineY = labelY + SIGNATURE_LINE_GAP_MM;
    rowColumns.forEach((col, idx) => {
      const { anchorX: ax } = resolveBorderlessSignatureColumnGeometry({
        leftX: CONTENT_LEFT,
        rightX: CONTENT_RIGHT,
        colCount: rowColumns.length,
        colIndex: idx,
        alignment: cityDateAlignment,
      });
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(toPdfSafeText(col.header), ax, labelY, { align: cityDateAlignment });

      const nameText = col.signerName?.trim() || '________________________';
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.3);
      doc.text(toPdfSafeText(nameText), ax, signLineY, { align: cityDateAlignment });

      if (col.roleTitle?.trim()) {
        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(7.6);
        doc.setTextColor(...PDF_COLORS.inkSecondary);
        doc.text(toPdfSafeText(col.roleTitle.trim()), ax, signLineY + 3.8, {
          align: cityDateAlignment,
        });
      }
    });
    maxBottomY = signLineY + 7;
  });

  return maxBottomY;
}

function stampHeadersAndFooters(
  doc: jsPDF,
  params: {
    documentNumber: string;
    periodLabel: string;
  },
): void {
  const totalPages = doc.getNumberOfPages();
  const { footerYMm } = A4_LAYOUT;

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);

    if (page >= 2) {
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      doc.text('DAILY REPORT OPERASIONAL HRD', CONTENT_LEFT, 10.5);

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.0);
      doc.setTextColor(...PDF_COLORS.inkMuted);
      doc.text(toPdfSafeText(`Periode: ${params.periodLabel}`), CONTENT_RIGHT, 10.5, {
        align: 'right',
      });

      doc.setDrawColor(...PALETTE.border);
      doc.setLineWidth(0.25);
      doc.line(CONTENT_LEFT, 12.2, CONTENT_RIGHT, 12.2);
    }

    doc.setDrawColor(...PDF_COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(CONTENT_LEFT, footerYMm - 3.2, CONTENT_RIGHT, footerYMm - 3.2);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(
      toPdfSafeText(`${DAILY_REPORT_FORM_CODE} · ${params.documentNumber}`),
      CONTENT_LEFT,
      footerYMm,
    );
    doc.text(
      toPdfSafeText(`Halaman ${page} dari ${totalPages}`),
      CONTENT_RIGHT,
      footerYMm,
      { align: 'right' },
    );
  }
}

export function buildDailyReportPdf(
  request: Extract<SubmissionRequest, { category: 'daily-report' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const details = request.details;
  const isPeriodMode = isDailyReportPeriodMode(details.typeCode);
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: details.employeeSnapshot,
    employeeRecord,
  });

  const picName = formatContractPersonName(identity.fullName) || '—';
  const picPos = identity.position?.trim() || 'HRD';
  const repName =
    formatContractPersonName(details.representativeName ?? '') ||
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName;
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const periodLabel = formatDailyReportPeriodLabel({
    typeCode: details.typeCode,
    reportDate: details.reportDate,
    startDate: details.startDate,
    endDate: details.endDate,
  });

  const entries = mergeDailyReportEntries(details.entries);
  const summary = calculateDailyReportSummary(entries);

  const doc = createA4PdfDoc({
    title: `Daily Report HRD - ${periodLabel}`,
    subject: `Daily Report Operasional HRD (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });
  doc.setLineHeightFactor(1.24);

  let y = drawFirstPageHeader(doc, {
    companyName,
    documentNumber: request.documentNumber,
    requestDate: request.requestDate,
    periodLabel,
    isPeriodMode,
  });

  // Section A: Identity & Period Metadata
  const metaRows: RowInput[] = [
    [
      { content: 'Pelapor (PIC)', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: toPdfSafeText(picName), styles: { fontStyle: 'bold' } },
      { content: 'NIK / ID', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: toPdfSafeText(identity.employeeCode?.trim() || '—') },
    ],
    [
      { content: 'Jabatan', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: toPdfSafeText(picPos) },
      { content: 'Departemen', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: toPdfSafeText(identity.department?.trim() || '—') },
    ],
    [
      { content: 'Jenis Laporan', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: isPeriodMode ? 'Rekap Periode' : 'Laporan Harian' },
      { content: 'Tanggal / Periode', styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg } },
      { content: toPdfSafeText(periodLabel) },
    ],
  ];

  const sourceNo = details.sourceChecklistNumber?.trim() ?? '';
  if (sourceNo) {
    metaRows.push([
      {
        content: 'Sumber Checklist',
        styles: { fontStyle: 'bold', fillColor: PALETTE.blueSoft, textColor: PALETTE.blue },
      },
      {
        content: toPdfSafeText(sourceNo),
        styles: { fontStyle: 'bold', fillColor: PALETTE.blueSoft },
      },
      {
        content: 'Periode Checklist',
        styles: { fontStyle: 'bold', fillColor: PALETTE.blueSoft, textColor: PALETTE.blue },
      },
      {
        content: toPdfSafeText(details.sourceChecklistPeriod?.trim() || '—'),
        styles: { fillColor: PALETTE.blueSoft },
      },
    ]);
  }

  autoTable(doc, {
    startY: y,
    margin: {
      top: CONTINUATION_TOP_Y,
      right: A4_LAYOUT.marginRightMm,
      bottom: OFFICIAL_DOC_MARGIN_BOTTOM_MM,
      left: A4_LAYOUT.marginLeftMm,
    },
    theme: 'grid',
    showHead: 'never',
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.1,
      cellPadding: { top: 2.0, right: 2.6, bottom: 2.0, left: 2.6 },
      lineColor: PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      overflow: 'linebreak',
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 33 },
      1: { cellWidth: 57 },
      2: { cellWidth: 33 },
      3: { cellWidth: 57 },
    },
    body: metaRows,
  });

  y = getLastAutoTableY(doc, y + 24) + 4.8;

  // Section B: KPI Strip
  y = drawKpiStrip(doc, y, summary);

  // Section C: Detailed Activity Table
  y = drawSectionHeading(
    doc,
    y,
    'A. Rincian Penjabaran Aktivitas',
    `${summary.selesai} selesai · ${summary.proses} proses · ${summary.belum} belum`,
  );

  const activityBody: RowInput[] = entries.map((entry, idx) => {
    const statusColors = resolveStatusColors(entry.status);
    const metaLines = [entry.label];
    if (entry.category?.trim()) {
      metaLines.push(`Kategori: ${entry.category.trim()}`);
    }
    if (
      entry.fromChecklist &&
      typeof entry.checkedCount === 'number' &&
      typeof entry.totalTargetDays === 'number' &&
      entry.totalTargetDays > 0
    ) {
      metaLines.push(`Checklist: ${entry.checkedCount}/${entry.totalTargetDays} hari`);
    }

    const detailText = formatEntryDetailText(entry);
    return [
      { content: String(idx + 1), styles: { halign: 'center', valign: 'top' } },
      {
        content: toPdfSafeText(metaLines.join('\n')),
        styles: { valign: 'top', fontSize: 7.9 },
      },
      {
        content: toPdfSafeText(formatDailyReportStatusLabel(entry.status)),
        styles: {
          halign: 'center',
          valign: 'middle',
          fontStyle: 'bold',
          fontSize: 7.6,
          fillColor: statusColors.fill,
          textColor: statusColors.text,
        },
      },
      {
        content: toPdfSafeText(detailText),
        styles: {
          valign: 'top',
          fontSize: 7.9,
          textColor: detailText === '—' ? PDF_COLORS.inkMuted : PDF_COLORS.inkBlack,
        },
      },
    ];
  });

  autoTable(doc, {
    startY: y,
    margin: {
      top: CONTINUATION_TOP_Y,
      right: A4_LAYOUT.marginRightMm,
      bottom: OFFICIAL_DOC_MARGIN_BOTTOM_MM,
      left: A4_LAYOUT.marginLeftMm,
    },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 7.9,
      cellPadding: { top: 2.2, right: 2.4, bottom: 2.2, left: 2.4 },
      lineColor: PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      overflow: 'linebreak',
    },
    headStyles: {
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 7.8,
      fillColor: PALETTE.blue,
      textColor: PDF_COLORS.white,
      lineColor: PALETTE.blueLine,
      lineWidth: 0.2,
      minCellHeight: 6.8,
    },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 47 },
      2: { cellWidth: 22 },
      3: { cellWidth: 102 },
    },
    head: [
      [
        { content: 'No', styles: { halign: 'center' } },
        'Aktivitas & Kategori',
        { content: 'Status', styles: { halign: 'center' } },
        'Penjabaran, Hasil & Catatan',
      ],
    ],
    body: activityBody,
  });

  y = getLastAutoTableY(doc, y + 36) + 5.2;

  // Section D: Executive Summary & Notes (optional)
  const execRows: RowInput[] = [];
  const pushExec = (label: string, value?: string | null) => {
    const trimmed = value?.trim() ?? '';
    if (!trimmed) return;
    execRows.push([
      {
        content: toPdfSafeText(label),
        styles: { fontStyle: 'bold', fillColor: PALETTE.labelBg, valign: 'top' },
      },
      {
        content: toPdfSafeText(trimmed),
        styles: { valign: 'top' },
      },
    ]);
  };

  pushExec('Ringkasan Umum', details.summary);
  pushExec('Sorotan / Pencapaian', details.highlights);
  pushExec('Kendala & Eskalasi', details.obstaclesSummary);
  pushExec('Rencana Kerja Berikutnya', details.nextDayPlan);
  pushExec('Lampiran / Bukti Pendukung', details.attachmentNote);

  if (execRows.length > 0) {
    y = drawSectionHeading(doc, y, 'B. Ringkasan Eksekutif & Catatan Atasan');
    autoTable(doc, {
      startY: y,
      margin: {
        top: CONTINUATION_TOP_Y,
        right: A4_LAYOUT.marginRightMm,
        bottom: OFFICIAL_DOC_MARGIN_BOTTOM_MM,
        left: A4_LAYOUT.marginLeftMm,
      },
      theme: 'grid',
      showHead: 'never',
      rowPageBreak: 'avoid',
      styles: {
        font: PDF_FONT_FAMILY,
        fontSize: 8.1,
        cellPadding: { top: 2.3, right: 2.6, bottom: 2.3, left: 2.6 },
        lineColor: PALETTE.border,
        lineWidth: 0.2,
        textColor: PDF_COLORS.inkBlack,
        overflow: 'linebreak',
      },
      columnStyles: {
        0: { cellWidth: 46 },
        1: { cellWidth: 134 },
      },
      body: execRows,
    });
    y = getLastAutoTableY(doc, y + 18) + 4.8;
  }

  // Closing statement
  const closingText =
    'Demikian Daily Report operasional ini disusun dengan sebenarnya sebagai laporan pelaksanaan tugas dan bukti dokumentasi kepada atasan langsung.';
  const wrappedClosing = doc.splitTextToSize(
    toPdfSafeText(closingText),
    CONTENT_WIDTH,
  ) as string[];
  y = ensurePdfPageSpace(doc, y, wrappedClosing.length * 4 + 34, {
    bottomLimitMm: BOTTOM_LIMIT,
    onNewPage: () => CONTINUATION_TOP_Y,
  });
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  for (const line of wrappedClosing) {
    doc.text(line, CONTENT_LEFT, y);
    y += 3.8;
  }
  y += 3.5;

  const issueCity = resolveDocumentIssueCity(request.issueCity);
  const formattedReqDate =
    request.requestDate?.trim() && isValidDateOnly(request.requestDate)
      ? formatDateOnlyId(request.requestDate)
      : '';
  const cityDateLine = formattedReqDate ? `${issueCity}, ${formattedReqDate}` : issueCity;

  y = drawSignatureSection(doc, {
    startY: y,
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
      leftX: CONTENT_LEFT,
      startY: y + 3,
      maxWidthMm: CONTENT_WIDTH,
      bottomLimitMm: OFFICIAL_DOC_BOTTOM_LIMIT_MM,
      newPageTopY: CONTINUATION_TOP_Y,
      fontSize: 8.2,
      lineHeightMm: 3.9,
    });
  }

  stampHeadersAndFooters(doc, {
    documentNumber: request.documentNumber,
    periodLabel,
  });

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: buildSubmissionPdfFilename({ request }),
    pageCount: doc.getNumberOfPages(),
    title: `Daily Report HRD - ${periodLabel}`,
  };
}
