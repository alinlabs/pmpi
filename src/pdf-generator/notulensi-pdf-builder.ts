import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { EmployeeRecord } from '../data/schemas/employee-schema';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import { resolveCombinedSignatureColumns } from '../features/documents/document-signature-config';
import { resolveEffectiveTembusanLines } from '../features/documents/document-tembusan';
import {
  PMPI_OFFICIAL_ENTITY,
  resolveDocumentIssueCity,
  resolveHrgaEmployeeIdentity,
} from '../features/documents/hrga-legal-helpers';
import {
  calculateNotulensiSummary,
  formatActionStatusLabel,
  formatAttendanceStatusLabel,
  formatNotulensiDateWithDay,
  formatNotulensiTimeRange,
  getNotulensiLabels,
  parseNotulensiNoteBullets,
  sanitizeNotulensiActions,
  sanitizeNotulensiDiscussions,
  sanitizeNotulensiParticipants,
  type NotulensiActionStatus,
  type NotulensiAttendanceStatus,
} from '../features/documents/notulensi';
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

export const NOTULENSI_FORM_CODE = 'PMPI-HRD-FRM-01-015';

const PALETTE = {
  blue: [29, 78, 216] as [number, number, number],
  blueLine: [30, 64, 175] as [number, number, number],
  blueSoft: [239, 246, 255] as [number, number, number],
  labelBg: [248, 250, 252] as [number, number, number],
  border: [203, 213, 225] as [number, number, number],
  emeraldBg: [236, 253, 245] as [number, number, number],
  emeraldInk: [6, 95, 70] as [number, number, number],
  amberBg: [255, 251, 235] as [number, number, number],
  amberInk: [146, 64, 14] as [number, number, number],
  slateBg: [241, 245, 249] as [number, number, number],
  slateInk: [71, 85, 105] as [number, number, number],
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

function resolveAttendanceColors(status: NotulensiAttendanceStatus): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  switch (status) {
    case 'HADIR':
      return { fill: PALETTE.emeraldBg, text: PALETTE.emeraldInk };
    case 'TERLAMBAT':
      return { fill: PALETTE.amberBg, text: PALETTE.amberInk };
    case 'IZIN':
    case 'TIDAK_HADIR':
    default:
      return { fill: PALETTE.slateBg, text: PALETTE.slateInk };
  }
}

function resolveActionColors(status: NotulensiActionStatus): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  switch (status) {
    case 'SELESAI':
      return { fill: PALETTE.emeraldBg, text: PALETTE.emeraldInk };
    case 'PROSES':
      return { fill: PALETTE.amberBg, text: PALETTE.amberInk };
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
    pdfTitle: string;
    pdfSubtitle: string;
    letterNumber?: string;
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
  doc.text(toPdfSafeText(`No. Form: ${NOTULENSI_FORM_CODE}`), CONTENT_RIGHT, topY + 2.6, {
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
  doc.text(toPdfSafeText(params.pdfTitle), CENTER_X, y, { align: 'center' });

  y += 4.3;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(params.pdfSubtitle), CENTER_X, y, { align: 'center' });

  const trimmedLetterNo = params.letterNumber?.trim() ?? '';
  if (trimmedLetterNo) {
    y += 4.0;
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(`Nomor: ${trimmedLetterNo}`), CENTER_X, y, { align: 'center' });
  }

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

function drawAccentTextBox(
  doc: jsPDF,
  startY: number,
  heading: string,
  body: string,
): number {
  const yHeading = drawSectionHeading(doc, startY, heading);
  autoTable(doc, {
    startY: yHeading,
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
      fontSize: 8.4,
      cellPadding: { top: 2.8, right: 3.4, bottom: 2.8, left: 3.6 },
      lineColor: PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      fillColor: PALETTE.labelBg,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: CONTENT_WIDTH },
    },
    body: [[toPdfSafeText(body)]],
  });
  return getLastAutoTableY(doc, yHeading + 12) + 4.5;
}

function drawSignatureSection(
  doc: jsPDF,
  params: {
    startY: number;
    request: Extract<SubmissionRequest, { category: 'notulensi' }>;
    isBeritaAcara: boolean;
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

  const { columns: rawColumns, cityDateAlignment } = resolveCombinedSignatureColumns({
    category: 'notulensi',
    primaryColumns: [
      {
        key: 'primary',
        header: params.isBeritaAcara ? 'Dibuat / Dicatat Oleh,' : 'Notulis / Penyusun,',
        roleTitle: params.picPosition || 'HRGA',
        signerName: params.picName,
      },
    ],
    signatureConfig: params.request.signatureConfig,
    ackFallbackName: params.repName,
    ackFallbackTitle: params.repTitle,
  });
  const columns =
    params.isBeritaAcara && !params.request.signatureConfig?.ackLabel?.trim()
      ? rawColumns.map((col) =>
          col.key === 'ack' ? { ...col, header: 'Penanggung Jawab / Mengetahui,' } : col,
        )
      : rawColumns;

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
    pdfTitle: string;
    docSubject: string;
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
      doc.text(toPdfSafeText(params.pdfTitle), CONTENT_LEFT, 10.5);

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.0);
      doc.setTextColor(...PDF_COLORS.inkMuted);
      const shortSubject =
        params.docSubject.length > 62
          ? `${params.docSubject.slice(0, 59)}...`
          : params.docSubject;
      doc.text(toPdfSafeText(shortSubject), CONTENT_RIGHT, 10.5, { align: 'right' });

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
      toPdfSafeText(`${NOTULENSI_FORM_CODE} · ${params.documentNumber}`),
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

export function buildNotulensiPdf(
  request: Extract<SubmissionRequest, { category: 'notulensi' }>,
  companyName: string,
  employeeRecord?: EmployeeRecord | null,
): GeneratedHrgaPdfResult {
  const details = request.details;
  const labels = getNotulensiLabels(details.typeCode);
  const identity = resolveHrgaEmployeeIdentity({
    employee: request.employee,
    snapshot: details.employeeSnapshot,
    employeeRecord,
  });

  const picName = formatContractPersonName(identity.fullName) || '—';
  const picPos = identity.position?.trim() || 'HRGA';
  const repName =
    formatContractPersonName(details.representativeName ?? '') ||
    PMPI_OFFICIAL_ENTITY.defaultHrgaSignerName;
  const repTitle =
    details.representativeTitle?.trim() || PMPI_OFFICIAL_ENTITY.defaultHrgaSignerTitle;

  const docTitle = details.title?.trim() || '—';
  const participants = sanitizeNotulensiParticipants(details.participants);
  const discussions = sanitizeNotulensiDiscussions(details.discussionItems);
  const actionItems = sanitizeNotulensiActions(details.actionItems);
  const summary = calculateNotulensiSummary({
    participants,
    discussionItems: discussions,
    actionItems,
  });
  const showParaf = details.showParticipantSignatures !== false;

  const pdfTitleText =
    details.title?.trim()
      ? `${labels.subtypeShortLabel} - ${details.title.trim()}`
      : labels.subtypeShortLabel;

  const doc = createA4PdfDoc({
    title: pdfTitleText,
    subject: `${labels.subtypeShortLabel} (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });
  doc.setLineHeightFactor(1.24);

  let y = drawFirstPageHeader(doc, {
    companyName,
    documentNumber: request.documentNumber,
    requestDate: request.requestDate,
    pdfTitle: labels.pdfTitle,
    pdfSubtitle: labels.pdfSubtitle,
    letterNumber: details.letterNumber,
  });

  // Section A: Identity / Metadata (borderless colon-aligned layout)
  const metaEntries: Array<{ label: string; value: string; prominent?: boolean }> = [
    {
      label: labels.isBeritaAcara ? 'Perihal / Judul' : 'Agenda / Judul',
      value: docTitle,
      prominent: true,
    },
    {
      label: 'Hari / Tanggal',
      value: formatNotulensiDateWithDay(details.eventDate),
    },
    {
      label: 'Waktu',
      value: formatNotulensiTimeRange(details.startTime, details.endTime),
    },
    {
      label: 'Media',
      value: details.meetingMedia || 'Tatap Muka',
    },
    {
      label: 'Lokasi / Ruang',
      value: details.location?.trim() || '—',
    },
    {
      label: 'Unit / Departemen',
      value: details.departmentUnit?.trim() || identity.department?.trim() || '—',
    },
    {
      label: labels.isBeritaAcara ? 'Penanggung Jawab' : 'Pimpinan Rapat',
      value: details.chairperson?.trim() || '—',
    },
    {
      label: labels.isBeritaAcara ? 'Pencatat / Notulis' : 'Notulis',
      value: picName !== '—' ? `${picName}${picPos ? ` (${picPos})` : ''}` : '—',
    },
    {
      label: 'Rujukan / Dasar',
      value: details.referenceContext?.trim() || '—',
    },
  ];

  const metaRows: RowInput[] = metaEntries.map((entry) => [
    {
      content: toPdfSafeText(entry.label),
      styles: {
        fontStyle: 'bold',
        fontSize: entry.prominent ? 8.6 : 8.4,
        textColor: PDF_COLORS.inkSecondary,
        cellPadding: {
          top: entry.prominent ? 1.0 : 0.75,
          right: 1.0,
          bottom: entry.prominent ? 1.3 : 0.75,
          left: 0,
        },
      },
    },
    {
      content: ':',
      styles: {
        fontStyle: 'bold',
        fontSize: entry.prominent ? 8.6 : 8.4,
        textColor: PDF_COLORS.inkSecondary,
        halign: 'center',
        cellPadding: {
          top: entry.prominent ? 1.0 : 0.75,
          right: 0,
          bottom: entry.prominent ? 1.3 : 0.75,
          left: 0,
        },
      },
    },
    {
      content: toPdfSafeText(entry.value),
      styles: {
        fontStyle: entry.prominent ? 'bold' : 'normal',
        fontSize: entry.prominent ? 9.1 : 8.5,
        textColor: entry.value === '—' ? PDF_COLORS.inkMuted : PDF_COLORS.inkBlack,
        cellPadding: {
          top: entry.prominent ? 1.0 : 0.75,
          right: 0,
          bottom: entry.prominent ? 1.3 : 0.75,
          left: 1.2,
        },
      },
    },
  ]);

  autoTable(doc, {
    startY: y,
    margin: {
      top: CONTINUATION_TOP_Y,
      right: A4_LAYOUT.marginRightMm,
      bottom: OFFICIAL_DOC_MARGIN_BOTTOM_MM,
      left: A4_LAYOUT.marginLeftMm,
    },
    theme: 'plain',
    showHead: 'never',
    tableWidth: CONTENT_WIDTH,
    styles: {
      font: PDF_FONT_FAMILY,
      lineWidth: 0,
      fillColor: false,
      overflow: 'linebreak',
      valign: 'top',
    },
    columnStyles: {
      0: { cellWidth: 37 },
      1: { cellWidth: 4 },
      2: { cellWidth: CONTENT_WIDTH - 41 },
    },
    body: metaRows,
  });

  y = getLastAutoTableY(doc, y + 36) + 2.4;
  doc.setDrawColor(...PALETTE.border);
  doc.setLineWidth(0.25);
  doc.line(CONTENT_LEFT, y, CONTENT_RIGHT, y);
  y += 5.4;

  // Section B: Background (optional)
  const backgroundText = details.background?.trim() ?? '';
  if (backgroundText) {
    y = drawAccentTextBox(doc, y, labels.backgroundLabel, backgroundText);
  }

  // Section C: Participants
  const participantMeta =
    summary.totalParticipants > 0
      ? `${summary.totalParticipants} orang · ${summary.hadirCount + summary.terlambatCount} hadir`
      : undefined;
  y = drawSectionHeading(doc, y, `A. ${labels.participantsSectionTitle}`, participantMeta);

  const participantHead: RowInput = showParaf
    ? [
        { content: 'No', styles: { halign: 'center' } },
        'Nama Lengkap',
        'Jabatan / Unit',
        'Peran',
        { content: 'Kehadiran', styles: { halign: 'center' } },
        { content: 'Paraf', styles: { halign: 'center' } },
      ]
    : [
        { content: 'No', styles: { halign: 'center' } },
        'Nama Lengkap',
        'Jabatan / Unit',
        'Peran',
        { content: 'Kehadiran', styles: { halign: 'center' } },
      ];

  const participantBody: RowInput[] =
    participants.length > 0
      ? participants.map((p, idx) => {
          const colors = resolveAttendanceColors(p.attendanceStatus);
          const posDept = [p.position, p.department].filter(Boolean).join(' · ') || '—';
          const row: RowInput = [
            { content: String(idx + 1), styles: { halign: 'center', valign: 'middle' } },
            { content: toPdfSafeText(p.name), styles: { fontStyle: 'bold', valign: 'middle' } },
            { content: toPdfSafeText(posDept), styles: { valign: 'middle' } },
            { content: toPdfSafeText(p.role || 'Peserta'), styles: { valign: 'middle' } },
            {
              content: toPdfSafeText(formatAttendanceStatusLabel(p.attendanceStatus)),
              styles: {
                halign: 'center',
                valign: 'middle',
                fontStyle: 'bold',
                fontSize: 7.4,
                fillColor: colors.fill,
                textColor: colors.text,
              },
            },
          ];
          if (showParaf) {
            row.push({ content: '', styles: { minCellHeight: 8.5 } });
          }
          return row;
        })
      : [
          [
            {
              content: 'Belum ada daftar peserta / pihak terkait yang dicatat.',
              colSpan: showParaf ? 6 : 5,
              styles: {
                halign: 'center',
                fontStyle: 'italic',
                textColor: PDF_COLORS.inkMuted,
                cellPadding: 3.2,
              },
            },
          ],
        ];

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
      fontSize: 8.0,
      cellPadding: { top: 2.0, right: 2.2, bottom: 2.0, left: 2.2 },
      lineColor: PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      overflow: 'linebreak',
      minCellHeight: showParaf && participants.length > 0 ? 8.5 : 6.2,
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
    columnStyles: showParaf
      ? {
          0: { cellWidth: 9 },
          1: { cellWidth: 45 },
          2: { cellWidth: 42 },
          3: { cellWidth: 28 },
          4: { cellWidth: 22 },
          5: { cellWidth: 34 },
        }
      : {
          0: { cellWidth: 9 },
          1: { cellWidth: 55 },
          2: { cellWidth: 54 },
          3: { cellWidth: 34 },
          4: { cellWidth: 28 },
        },
    head: [participantHead],
    body: participantBody,
  });

  y = getLastAutoTableY(doc, y + 18) + 5.2;

  // Section D: Discussions / Chronology (numbered points & bulleted sub-items)
  const decisionWord = labels.isBeritaAcara ? 'penanganan' : 'keputusan';
  const discussionMeta =
    summary.totalDiscussions > 0
      ? `${summary.totalDiscussions} poin${summary.totalDecisions > 0 ? ` · ${summary.totalDecisions} ${decisionWord}` : ''}`
      : undefined;
  y = drawSectionHeading(doc, y, `B. ${labels.discussionSectionTitle}`, discussionMeta);
  y += 2.6;

  if (discussions.length === 0) {
    y = ensurePdfPageSpace(doc, y, 6, {
      bottomLimitMm: BOTTOM_LIMIT,
      onNewPage: () => CONTINUATION_TOP_Y + 2,
    });
    doc.setFont(PDF_FONT_FAMILY, 'italic');
    doc.setFontSize(8.2);
    doc.setTextColor(...PDF_COLORS.inkMuted);
    doc.text(
      toPdfSafeText('Belum ada poin pembahasan / kronologi yang dicatat.'),
      CONTENT_LEFT + 3.0,
      y,
    );
    y += 5.4;
  } else {
    const numX = CONTENT_LEFT + 0.5;
    const topicX = CONTENT_LEFT + 7.0;
    const topicMaxW = CONTENT_WIDTH - 7.0;
    const bulletDotX = CONTENT_LEFT + 8.6;
    const bulletTextX = CONTENT_LEFT + 11.4;
    const bulletTextMaxW = CONTENT_WIDTH - 11.4;
    const decisionHeading = labels.isBeritaAcara
      ? 'Penanganan / Hasil:'
      : 'Keputusan / Kesepakatan:';

    discussions.forEach((item, idx) => {
      const noteBullets = parseNotulensiNoteBullets(item.notes);
      const speaker = item.speaker?.trim() ?? '';
      const decision = item.decision?.trim() ?? '';

      // Avoid stranding a numbered topic heading alone at the bottom of a page
      const minLeadHeight = noteBullets.length > 0 || decision || speaker ? 14 : 7;
      y = ensurePdfPageSpace(doc, y, minLeadHeight, {
        bottomLimitMm: BOTTOM_LIMIT,
        onNewPage: () => CONTINUATION_TOP_Y + 2,
      });

      // Number marker
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(`${idx + 1}.`, numX, y);

      // Topic heading
      const wrappedTopic = doc.splitTextToSize(
        toPdfSafeText(item.topic || `Poin ${idx + 1}`),
        topicMaxW,
      ) as string[];
      wrappedTopic.forEach((line, lineIdx) => {
        if (lineIdx > 0) {
          y = ensurePdfPageSpace(doc, y, 4.2, {
            bottomLimitMm: BOTTOM_LIMIT,
            onNewPage: () => CONTINUATION_TOP_Y + 2,
          });
          doc.setFont(PDF_FONT_FAMILY, 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(...PDF_COLORS.inkBlack);
        }
        doc.text(line, topicX, y);
        y += 3.9;
      });

      // Optional speaker / PIC line
      if (speaker) {
        y = ensurePdfPageSpace(doc, y, 4.0, {
          bottomLimitMm: BOTTOM_LIMIT,
          onNewPage: () => CONTINUATION_TOP_Y + 2,
        });
        doc.setFont(PDF_FONT_FAMILY, 'italic');
        doc.setFontSize(7.7);
        doc.setTextColor(...PDF_COLORS.inkSecondary);
        doc.text(
          toPdfSafeText(
            `${labels.isBeritaAcara ? 'Pihak terkait' : 'Disampaikan oleh'}: ${speaker}`,
          ),
          topicX,
          y,
          { maxWidth: topicMaxW },
        );
        y += 3.6;
      }

      // Note bullet points
      if (noteBullets.length > 0) {
        y += 0.3;
        for (const bullet of noteBullets) {
          doc.setFont(PDF_FONT_FAMILY, 'normal');
          doc.setFontSize(8.4);
          const wrappedBullet = doc.splitTextToSize(
            toPdfSafeText(bullet.text),
            bulletTextMaxW,
          ) as string[];
          wrappedBullet.forEach((line, lineIdx) => {
            y = ensurePdfPageSpace(doc, y, 4.2, {
              bottomLimitMm: BOTTOM_LIMIT,
              onNewPage: () => CONTINUATION_TOP_Y + 2,
            });
            if (lineIdx === 0 && !bullet.isNumbered) {
              doc.setFillColor(...PDF_COLORS.inkSecondary);
              doc.circle(bulletDotX, y - 0.95, 0.55, 'F');
            }
            doc.setFont(PDF_FONT_FAMILY, 'normal');
            doc.setFontSize(8.4);
            doc.setTextColor(...PDF_COLORS.inkBlack);
            doc.text(line, bulletTextX, y);
            y += 3.85;
          });
          y += 0.55;
        }
      }

      // Optional decision / outcome bullet
      if (decision) {
        const decisionParagraphs = parseNotulensiNoteBullets(decision);
        const decisionText =
          decisionParagraphs.length === 1
            ? decisionParagraphs[0].text
            : decisionParagraphs.map((p) => p.text).join('\n');

        y = ensurePdfPageSpace(doc, y, 4.8, {
          bottomLimitMm: BOTTOM_LIMIT,
          onNewPage: () => CONTINUATION_TOP_Y + 2,
        });
        y += 0.3;

        doc.setFillColor(...PALETTE.blue);
        doc.rect(bulletDotX - 0.55, y - 1.5, 1.1, 1.1, 'F');

        doc.setFont(PDF_FONT_FAMILY, 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...PALETTE.blueLine);
        const prefixText = toPdfSafeText(`${decisionHeading} `);
        const prefixW = doc.getTextWidth(prefixText);

        doc.setFont(PDF_FONT_FAMILY, 'normal');
        doc.setFontSize(8.3);
        const singleLineSafe =
          !decisionText.includes('\n') &&
          prefixW + doc.getTextWidth(toPdfSafeText(decisionText)) <= bulletTextMaxW;

        if (singleLineSafe) {
          doc.setFont(PDF_FONT_FAMILY, 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(...PALETTE.blueLine);
          doc.text(prefixText, bulletTextX, y);

          doc.setFont(PDF_FONT_FAMILY, 'normal');
          doc.setFontSize(8.3);
          doc.setTextColor(...PDF_COLORS.inkBlack);
          doc.text(toPdfSafeText(decisionText), bulletTextX + prefixW, y);
          y += 4.0;
        } else {
          doc.setFont(PDF_FONT_FAMILY, 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(...PALETTE.blueLine);
          doc.text(toPdfSafeText(decisionHeading), bulletTextX, y);
          y += 3.8;

          const decLines = decisionText.split('\n');
          for (const para of decLines) {
            doc.setFont(PDF_FONT_FAMILY, 'normal');
            doc.setFontSize(8.3);
            const wrappedDec = doc.splitTextToSize(
              toPdfSafeText(para),
              bulletTextMaxW,
            ) as string[];
            for (const line of wrappedDec) {
              y = ensurePdfPageSpace(doc, y, 4.2, {
                bottomLimitMm: BOTTOM_LIMIT,
                onNewPage: () => CONTINUATION_TOP_Y + 2,
              });
              doc.setFont(PDF_FONT_FAMILY, 'normal');
              doc.setFontSize(8.3);
              doc.setTextColor(...PDF_COLORS.inkBlack);
              doc.text(line, bulletTextX, y);
              y += 3.85;
            }
          }
        }
      }

      y += idx < discussions.length - 1 ? 2.6 : 1.4;
    });

    y += 2.6;
  }

  // Section E: Conclusion / Summary (optional)
  let nextSectionLetterCode = 'C'.charCodeAt(0);
  const summaryText = details.summary?.trim() ?? '';
  const conclusionText = details.conclusion?.trim() ?? '';
  const combinedConclusion = [summaryText, conclusionText]
    .filter((part, idx, arr) => part && arr.indexOf(part) === idx)
    .join('\n\n');

  if (combinedConclusion) {
    const letter = String.fromCharCode(nextSectionLetterCode++);
    y = drawAccentTextBox(doc, y, `${letter}. ${labels.conclusionLabel}`, combinedConclusion);
  }

  // Section F: Action Items (optional)
  if (actionItems.length > 0) {
    const letter = String.fromCharCode(nextSectionLetterCode++);
    const actionMeta = `${summary.totalActions} item · ${summary.actionSelesaiCount} selesai`;
    y = drawSectionHeading(doc, y, `${letter}. Rencana Tindak Lanjut (Action Items)`, actionMeta);

    const actionBody: RowInput[] = actionItems.map((item, idx) => {
      const colors = resolveActionColors(item.status);
      const taskText = item.note?.trim()
        ? `${item.task}\nCatatan: ${item.note.trim()}`
        : item.task;
      return [
        { content: String(idx + 1), styles: { halign: 'center', valign: 'top' } },
        { content: toPdfSafeText(taskText), styles: { valign: 'top' } },
        { content: toPdfSafeText(item.pic || '—'), styles: { valign: 'top' } },
        {
          content: toPdfSafeText(safeFormatDate(item.dueDate)),
          styles: { halign: 'center', valign: 'top', fontSize: 7.7 },
        },
        {
          content: toPdfSafeText(formatActionStatusLabel(item.status)),
          styles: {
            halign: 'center',
            valign: 'middle',
            fontStyle: 'bold',
            fontSize: 7.5,
            fillColor: colors.fill,
            textColor: colors.text,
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
        fontSize: 8.0,
        cellPadding: { top: 2.1, right: 2.4, bottom: 2.1, left: 2.4 },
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
        1: { cellWidth: 89 },
        2: { cellWidth: 36 },
        3: { cellWidth: 26 },
        4: { cellWidth: 20 },
      },
      head: [
        [
          { content: 'No', styles: { halign: 'center' } },
          'Uraian Tindak Lanjut',
          'PIC',
          { content: 'Target', styles: { halign: 'center' } },
          { content: 'Status', styles: { halign: 'center' } },
        ],
      ],
      body: actionBody,
    });

    y = getLastAutoTableY(doc, y + 18) + 4.8;
  }

  // Attachment note (optional)
  const attachmentText = details.attachmentNote?.trim() ?? '';
  if (attachmentText) {
    y = ensurePdfPageSpace(doc, y, 10, {
      bottomLimitMm: BOTTOM_LIMIT,
      onNewPage: () => CONTINUATION_TOP_Y,
    });
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.0);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Lampiran / Bukti Pendukung:', CONTENT_LEFT, y);
    y += 3.8;
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8.0);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    const wrappedAttach = doc.splitTextToSize(
      toPdfSafeText(attachmentText),
      CONTENT_WIDTH,
    ) as string[];
    for (const line of wrappedAttach) {
      y = ensurePdfPageSpace(doc, y, 4.2, {
        bottomLimitMm: BOTTOM_LIMIT,
        onNewPage: () => CONTINUATION_TOP_Y,
      });
      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(8.0);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      doc.text(line, CONTENT_LEFT, y);
      y += 3.7;
    }
    y += 2.2;
  }

  // Closing statement
  const wrappedClosing = doc.splitTextToSize(
    toPdfSafeText(labels.closingStatement),
    CONTENT_WIDTH,
  ) as string[];
  y = ensurePdfPageSpace(doc, y, wrappedClosing.length * 4 + 34, {
    bottomLimitMm: BOTTOM_LIMIT,
    onNewPage: () => CONTINUATION_TOP_Y,
  });
  doc.setFont(PDF_FONT_FAMILY, 'italic');
  doc.setFontSize(8.3);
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
    isBeritaAcara: labels.isBeritaAcara,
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
    pdfTitle: labels.pdfTitle,
    docSubject: docTitle !== '—' ? docTitle : request.documentNumber,
  });

  const bytes = new Uint8Array(doc.output('arraybuffer'));
  return {
    bytes,
    filename: buildSubmissionPdfFilename({ request }),
    pageCount: doc.getNumberOfPages(),
    title: pdfTitleText,
  };
}
