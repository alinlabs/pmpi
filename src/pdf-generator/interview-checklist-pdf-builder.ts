import type { jsPDF } from 'jspdf';
import autoTable, { type RowInput } from 'jspdf-autotable';
import type { SubmissionRequest } from '../data/schemas/submission-request-schema';
import { formatContractPersonName } from '../features/employees/employee-proper-case';
import {
  calculateInterviewScoreSummary,
  formatInterviewCompensationStatusLabel,
  INTERVIEW_RECOMMENDATION_OPTIONS,
  INTERVIEW_SECTIONS,
  mergeInterviewCompensationItems,
  mergeInterviewCriteriaItems,
  mergeInterviewHandoverItems,
  normalizeInterviewScoreValue,
  type InterviewScoreValue,
} from '../features/documents/interview-checklist';
import { resolveDocumentIssueCity } from '../features/documents/hrga-legal-helpers';
import { resolveCombinedSignatureColumns } from '../features/documents/document-signature-config';
import { resolveEffectiveTembusanLines } from '../features/documents/document-tembusan';
import { formatDateOnlyId } from '../lib/date-only';
import { PMPI_PKWT_LOGO_DATA_URL } from './fonts/pmpi-logo-data';
import { PDF_FONT_FAMILY } from './fonts/register-cambria';
import {
  PDF_HEADER_TITLE_GAP_MM,
  drawConfiguredHeaderRule,
  getActivePdfChromeOptions,
} from './pdf-chrome-options';
import type { GeneratedHrgaPdfResult } from './hrga-pdf-builders';
import {
  chunkSignatureRows,
  createA4PdfDoc,
  ensurePdfPageSpace,
  FORM_A4_LAYOUT,
  getLastAutoTableY,
  PDF_COLORS,
  resolveBorderlessSignatureColumnGeometry,
  SIGNATURE_RULE_GAP_MM,
  stampPdfA4Footers,
  toPdfSafeText,
} from './pdf-layout';
import { buildSubmissionPdfFilename } from './pdf-filename';
import { drawDocumentTembusanPdf } from './tembusan-pdf-helper';

const PDF_TABLE_PALETTE = {
  headerBlue: [29, 78, 216] as [number, number, number], // #1D4ED8 full PT PMPI royal blue
  headerBlueLine: [30, 64, 175] as [number, number, number], // #1E40AF crisp dark-blue column line
  labelFill: [249, 250, 251] as [number, number, number], // #F9FAFB subtle label column
  zebraRow: [252, 252, 253] as [number, number, number], // very light alternating tint
  border: [148, 163, 184] as [number, number, number], // #94A3B8 crisp printable grid
  divider: [203, 213, 225] as [number, number, number], // #CBD5E1 subtle divider line
} as const;

export const INTERVIEW_CHECKLIST_FORM_CODE = 'PMPI-HRD-FRM-01-012';

function makePdfFilename(request: SubmissionRequest): string {
  return buildSubmissionPdfFilename({ request });
}

function drawPlainCheckbox(
  doc: jsPDF,
  x: number,
  y: number,
  size: number,
  checked: boolean,
): void {
  doc.setDrawColor(...PDF_COLORS.inkBlack);
  doc.setLineWidth(0.26);
  doc.rect(x, y, size, size);

  if (checked) {
    doc.setDrawColor(...PDF_COLORS.inkBlack);
    doc.setLineWidth(0.46);
    doc.line(x + 0.65, y + size * 0.54, x + size * 0.42, y + size * 0.8);
    doc.line(x + size * 0.42, y + size * 0.8, x + size * 0.84, y + size * 0.22);
    doc.setLineWidth(0.26);
  }
}

function drawInterviewChecklistHeader(
  doc: jsPDF,
  params: {
    companyName: string;
    documentNumber: string;
    requestDate: string;
    subtypeLabel: string;
  },
): number {
  const { marginLeftMm, marginRightMm, widthMm, centerX } = FORM_A4_LAYOUT;
  const rightX = widthMm - marginRightMm;
  const topY = 11;

  // Left: PT PMPI official logo & HRGA line
  const chrome = getActivePdfChromeOptions();
  const logoW = 42;
  const logoH = logoW / (640 / 136);
  if (chrome.showHeaderKop) {
    doc.addImage(PMPI_PKWT_LOGO_DATA_URL, 'PNG', marginLeftMm, topY, logoW, logoH);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(
      toPdfSafeText(`${params.companyName} · Divisi HRGA`),
      marginLeftMm,
      topY + logoH + 3.6,
    );
  }

  // Right: Plain aligned form reference metadata (no box/card)
  const dateLabel = params.requestDate ? formatDateOnlyId(params.requestDate) : '';
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(8.0);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(`No. Form: ${INTERVIEW_CHECKLIST_FORM_CODE}`), rightX, topY + 3.2, {
    align: 'right',
  });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(toPdfSafeText(`Ref Lokal: ${params.documentNumber}`), rightX, topY + 7.2, {
    align: 'right',
  });
  doc.text(toPdfSafeText(`Tgl Interview: ${dateLabel}`), rightX, topY + 11.2, {
    align: 'right',
  });

  // Clean configured header separator line
  const ruleY = topY + logoH + 6.0;
  drawConfiguredHeaderRule(doc, marginLeftMm, ruleY, rightX, {
    primaryColor: PDF_COLORS.inkBlack,
    primaryWidth: 0.5,
    secondaryWidth: 0.22,
    gapMm: 0.9,
  });

  // Plain Centered Title (centered inside 4cm..3cm printable zone)
  const titleY = ruleY + PDF_HEADER_TITLE_GAP_MM;
  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(11.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text('FORM CHECKLIST HASIL INTERVIEW HR', centerX, titleY, { align: 'center' });

  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(...PDF_COLORS.inkSecondary);
  doc.text(
    toPdfSafeText(
      `Evaluasi Tahap HRGA & Handover ke Tahap Interview User · ${params.subtypeLabel}`,
    ),
    centerX,
    titleY + 4.5,
    { align: 'center' },
  );

  return titleY + 8.5;
}

function drawPlainSectionHeading(
  doc: jsPDF,
  currentY: number,
  title: string,
  subtitle?: string,
  rightSummary?: string,
): number {
  const { marginLeftMm, contentWidthMm } = FORM_A4_LAYOUT;
  const rightX = marginLeftMm + contentWidthMm;
  const minRequired = subtitle ? 20 : 16;
  const y = ensurePdfPageSpace(doc, currentY, minRequired);

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(title), marginLeftMm, y);

  if (rightSummary) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(toPdfSafeText(rightSummary), rightX, y, { align: 'right' });
  }

  let nextY = y + 3.8;
  if (subtitle) {
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    const subLines = doc.splitTextToSize(
      toPdfSafeText(subtitle),
      contentWidthMm,
    ) as string[];
    subLines.forEach((line) => {
      doc.text(line, marginLeftMm, nextY);
      nextY += 3.3;
    });
    nextY += 0.6;
  }

  return nextY;
}

function drawInterviewBlueDividerCard(
  doc: jsPDF,
  currentY: number,
  title: string,
  minFollowSpaceMm = 18,
): number {
  const { marginLeftMm, contentWidthMm } = FORM_A4_LAYOUT;
  const cardHeightMm = 10.5;
  const y = ensurePdfPageSpace(doc, currentY, cardHeightMm + minFollowSpaceMm);

  doc.setFillColor(...PDF_TABLE_PALETTE.headerBlue);
  doc.roundedRect(marginLeftMm, y, contentWidthMm, cardHeightMm, 1.5, 1.5, 'F');

  doc.setFont(PDF_FONT_FAMILY, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...PDF_COLORS.white);
  doc.text(
    toPdfSafeText(title),
    marginLeftMm + contentWidthMm / 2,
    y + 6.9,
    { align: 'center' },
  );

  return y + cardHeightMm + 8.5;
}

export function buildInterviewChecklistPdf(
  request: Extract<SubmissionRequest, { category: 'checklist-interview' }>,
  companyName: string,
  subtypeLabel?: string,
): GeneratedHrgaPdfResult {
  const details = request.details;
  const candidateName = formatContractPersonName(request.employee.fullName) || '';
  const candidatePosition = request.employee.position?.trim() || '';
  const candidateDepartment = request.employee.department?.trim() || '';
  const candidateContact = request.employee.employeeNumber?.trim() || '';
  const resolvedSubtypeLabel =
    subtypeLabel?.trim() ||
    (details.typeCode === 'INTERVIEW_HR_SUPERVISOR'
      ? 'Interview HR - Koordinator / Supervisor'
      : 'Interview HR - Staff / Admin');

  const criteriaItems = mergeInterviewCriteriaItems(details.criteriaItems);
  const compensationItems = mergeInterviewCompensationItems(details.compensationItems);
  const handoverItems = mergeInterviewHandoverItems(details.handoverItems);
  const summary = calculateInterviewScoreSummary(criteriaItems);

  const doc = createA4PdfDoc({
    title: `Form Checklist Hasil Interview HR - ${candidateName || 'Kandidat'}`,
    subject: `Form Checklist Hasil Interview HR (${request.documentNumber})`,
    author: companyName,
    creator: `${companyName} PDF Generator`,
  });

  let y = drawInterviewChecklistHeader(doc, {
    companyName,
    documentNumber: request.documentNumber,
    requestDate: request.requestDate,
    subtypeLabel: resolvedSubtypeLabel,
  });

  // Candidate & Interview Context (borderless two-column aligned colon text, no table/card)
  const interviewerFull = [
    formatContractPersonName(details.interviewerName ?? '') || '',
    details.interviewerTitle?.trim() || '',
  ]
    .filter(Boolean)
    .join(' · ');

  const profileRows: ReadonlyArray<{
    leftLabel: string;
    leftValue: string;
    leftBold?: boolean;
    rightLabel: string;
    rightValue: string;
    rightBold?: boolean;
  }> = [
    {
      leftLabel: 'Nama Kandidat',
      leftValue: candidateName,
      leftBold: true,
      rightLabel: 'Posisi yang Dilamar',
      rightValue: candidatePosition,
      rightBold: true,
    },
    {
      leftLabel: 'Departemen Tujuan',
      leftValue: candidateDepartment,
      rightLabel: 'Kontak / No. WhatsApp',
      rightValue: candidateContact,
    },
    {
      leftLabel: 'Metode Interview',
      leftValue: details.interviewMethod || 'Tatap Muka',
      rightLabel: 'Tanggal Interview',
      rightValue: request.requestDate ? formatDateOnlyId(request.requestDate) : '',
    },
    {
      leftLabel: 'Perusahaan Terakhir',
      leftValue: details.lastCompany?.trim() ?? '',
      rightLabel: 'Jabatan Terakhir',
      rightValue: details.lastPosition?.trim() ?? '',
    },
    {
      leftLabel: 'Pendidikan / Domisili',
      leftValue: details.candidateEducation?.trim() ?? '',
      rightLabel: 'Interviewer HR',
      rightValue: interviewerFull,
    },
  ];

  const leftLabelX = FORM_A4_LAYOUT.marginLeftMm;
  const leftColonX = leftLabelX + 29.5;
  const leftValueX = leftColonX + 2.2;
  const leftMaxValW = leftLabelX + 68 - leftValueX;

  const rightLabelX = FORM_A4_LAYOUT.marginLeftMm + 70;
  const rightColonX = rightLabelX + 31.5;
  const rightValueX = rightColonX + 2.2;
  const rightMaxValW = FORM_A4_LAYOUT.marginLeftMm + FORM_A4_LAYOUT.contentWidthMm - rightValueX;

  const profileFontSize = 8.1;
  const profileLineH = 3.8;
  y += 2;

  for (const row of profileRows) {
    doc.setFont(PDF_FONT_FAMILY, row.leftBold ? 'bold' : 'normal');
    doc.setFontSize(profileFontSize);
    const leftValText = toPdfSafeText(row.leftValue);
    const leftLines: string[] = leftValText
      ? doc.splitTextToSize(leftValText, leftMaxValW)
      : [];

    doc.setFont(PDF_FONT_FAMILY, row.rightBold ? 'bold' : 'normal');
    doc.setFontSize(profileFontSize);
    const rightValText = toPdfSafeText(row.rightValue);
    const rightLines: string[] = rightValText
      ? doc.splitTextToSize(rightValText, rightMaxValW)
      : [];

    const lineCount = Math.max(1, leftLines.length, rightLines.length);
    const rowHeight = lineCount * profileLineH + 1.3;
    y = ensurePdfPageSpace(doc, y, rowHeight);

    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.setFontSize(profileFontSize);

    // Left pair
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.text(toPdfSafeText(row.leftLabel), leftLabelX, y);
    doc.text(':', leftColonX, y);
    if (leftLines.length > 0) {
      doc.setFont(PDF_FONT_FAMILY, row.leftBold ? 'bold' : 'normal');
      leftLines.forEach((line, idx) => {
        doc.text(line, leftValueX, y + idx * profileLineH);
      });
    }

    // Right pair
    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.text(toPdfSafeText(row.rightLabel), rightLabelX, y);
    doc.text(':', rightColonX, y);
    if (rightLines.length > 0) {
      doc.setFont(PDF_FONT_FAMILY, row.rightBold ? 'bold' : 'normal');
      rightLines.forEach((line, idx) => {
        doc.text(line, rightValueX, y + idx * profileLineH);
      });
    }

    y += rowHeight;
  }

  y += 2;

  // Connected Card: Hasil Penilaian (blue 14pt centered header) + White Body with Blue Outline + Ringkasan + 3-column A | B | C table + centered non-bold description
  {
    const cardX = FORM_A4_LAYOUT.marginLeftMm;
    const cardW = FORM_A4_LAYOUT.contentWidthMm;
    const centerX = cardX + cardW / 2;
    const headerH = 10.5;
    const bodyH = 28.0;
    const totalCardH = headerH + bodyH;
    const radius = 1.5;

    y = ensurePdfPageSpace(doc, y, totalCardH + 14);

    // 1. White outer card base
    doc.setFillColor(...PDF_COLORS.white);
    doc.roundedRect(cardX, y, cardW, totalCardH, radius, radius, 'F');

    // 2. Full blue header (rounded top corners, flat bottom edge)
    doc.setFillColor(...PDF_TABLE_PALETTE.headerBlue);
    doc.roundedRect(cardX, y, cardW, headerH, radius, radius, 'F');
    doc.rect(cardX, y + headerH - radius, cardW, radius, 'F');

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...PDF_COLORS.white);
    doc.text('Hasil Penilaian', centerX, y + 6.9, { align: 'center' });

    // 3. Body content: centered "Ringkasan" title -> 3-column A | B | C table -> centered non-bold explanation below
    const bodyTop = y + headerH;
    const innerX = cardX + 4;
    const innerW = cardW - 8;

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text('Ringkasan', centerX, bodyTop + 5.5, { align: 'center' });

    // 3-column A | B | C table
    const gridY = bodyTop + 8.0;
    const headRowH = 5.6;
    const valRowH = 6.6;
    const gridH = headRowH + valRowH;
    const colW3 = innerW / 3;

    // Header row background
    doc.setFillColor(239, 246, 255); // #EFF6FF
    doc.rect(innerX, gridY, innerW, headRowH, 'F');

    // Grid border & column/row dividers
    doc.setDrawColor(...PDF_TABLE_PALETTE.border);
    doc.setLineWidth(0.22);
    doc.rect(innerX, gridY, innerW, gridH);
    doc.line(innerX, gridY + headRowH, innerX + innerW, gridY + headRowH);
    doc.line(innerX + colW3, gridY, innerX + colW3, gridY + gridH);
    doc.line(innerX + colW3 * 2, gridY, innerX + colW3 * 2, gridY + gridH);

    const colLabels = ['A', 'B', 'C'] as const;
    const colCounts = [summary.countA, summary.countB, summary.countC] as const;

    for (let i = 0; i < 3; i += 1) {
      const centerColX = innerX + colW3 * i + colW3 / 2;
      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...PDF_TABLE_PALETTE.headerBlue);
      doc.text(colLabels[i], centerColX, gridY + 3.9, { align: 'center' });

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(9.2);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(String(colCounts[i]), centerColX, gridY + headRowH + 4.6, {
        align: 'center',
      });
    }

    // Centered non-bold scale explanation underneath the 3-column table
    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.9);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    doc.text(
      'A = Baik / Sesuai  |  B = Cukup / Perlu Pendalaman  |  C = Kurang / Belum Sesuai',
      centerX,
      gridY + gridH + 4.8,
      { align: 'center' },
    );

    // 4. Continuous blue outer outline connecting header + body
    doc.setDrawColor(...PDF_TABLE_PALETTE.headerBlue);
    doc.setLineWidth(0.45);
    doc.roundedRect(cardX, y, cardW, totalCardH, radius, radius, 'S');

    y += totalCardH + 9.5;
  }

  // Sections A, B, C, D Criteria Tables (normal black section headings + full blue table head with white text + A/B/C only)
  const scoreColumns: readonly Exclude<InterviewScoreValue, ''>[] = ['A', 'B', 'C'];

  for (const section of INTERVIEW_SECTIONS) {
    const sectionItems = criteriaItems.filter((item) => item.section === section.key);
    const sectionSummary = calculateInterviewScoreSummary(sectionItems);
    const summaryText = `A : ${sectionSummary.countA} · B : ${sectionSummary.countB} · C : ${sectionSummary.countC}`;

    y = drawPlainSectionHeading(doc, y, section.title, section.subtitle, summaryText);

    const bodyRows: RowInput[] = sectionItems.map((item, idx) => [
      { content: String(idx + 1), styles: { halign: 'center' } },
      { content: toPdfSafeText(item.label) },
      { content: '', styles: { halign: 'center' } },
      { content: '', styles: { halign: 'center' } },
      { content: '', styles: { halign: 'center' } },
      { content: toPdfSafeText(item.note?.trim() ?? '') },
    ]);

    autoTable(doc, {
      startY: y,
      margin: {
        left: FORM_A4_LAYOUT.marginLeftMm,
        right: FORM_A4_LAYOUT.marginRightMm,
        top: FORM_A4_LAYOUT.marginTopMm,
        bottom: FORM_A4_LAYOUT.marginBottomMm,
      },
      theme: 'grid',
      tableWidth: FORM_A4_LAYOUT.contentWidthMm,
      rowPageBreak: 'avoid',
      showHead: 'everyPage',
      head: [
        [
          { content: 'No', styles: { halign: 'center' } },
          { content: 'Aspek Penilaian HR' },
          { content: 'A', styles: { halign: 'center' } },
          { content: 'B', styles: { halign: 'center' } },
          { content: 'C', styles: { halign: 'center' } },
          { content: 'Catatan / Observasi HR' },
        ],
      ],
      body: bodyRows,
      headStyles: {
        fillColor: PDF_TABLE_PALETTE.headerBlue,
        textColor: PDF_COLORS.white,
        font: PDF_FONT_FAMILY,
        fontStyle: 'bold',
        fontSize: 8.0,
        lineColor: PDF_TABLE_PALETTE.headerBlueLine,
        lineWidth: 0.22,
        cellPadding: { top: 2.2, right: 1.5, bottom: 2.2, left: 1.5 },
      },
      alternateRowStyles: {
        fillColor: PDF_TABLE_PALETTE.zebraRow,
      },
      columnStyles: {
        0: { cellWidth: 7, halign: 'center' },
        1: { cellWidth: 64 },
        2: { cellWidth: 9, halign: 'center' },
        3: { cellWidth: 9, halign: 'center' },
        4: { cellWidth: 9, halign: 'center' },
        5: { cellWidth: 42 },
      },
      styles: {
        font: PDF_FONT_FAMILY,
        fontSize: 8.1,
        lineColor: PDF_TABLE_PALETTE.border,
        lineWidth: 0.2,
        textColor: PDF_COLORS.inkBlack,
        cellPadding: { top: 2.1, right: 2, bottom: 2.1, left: 2 },
        valign: 'middle',
      },
      didDrawCell: (data) => {
        if (
          data.section === 'body' &&
          data.column.index >= 2 &&
          data.column.index <= 4
        ) {
          const item = sectionItems[data.row.index];
          if (!item) return;
          const expectedScore = scoreColumns[data.column.index - 2];
          const cbSize = 3.4;
          const cbX = data.cell.x + (data.cell.width - cbSize) / 2;
          const cbY = data.cell.y + (data.cell.height - cbSize) / 2;
          drawPlainCheckbox(
            doc,
            cbX,
            cbY,
            cbSize,
            normalizeInterviewScoreValue(item.score) === expectedScore,
          );
        }
      },
    });

    y = getLastAutoTableY(doc, y) + 10.5;
  }

  // Divider Banner before non-assessment sections
  y = drawInterviewBlueDividerCard(
    doc,
    y,
    'Kompensasi, Handover & Rekomendasi',
    30,
  );

  // Kompensasi, Benefit & Ketersediaan
  y = drawPlainSectionHeading(
    doc,
    y,
    'Kompensasi, Benefit & Ketersediaan Bergabung',
    'Konfirmasi keselarasan ekspektasi gaji, fasilitas, notice period, serta kesiapan lokasi/hari kerja.',
  );

  const compRows: RowInput[] = compensationItems.map((item, idx) => [
    { content: String(idx + 1), styles: { halign: 'center' } },
    { content: toPdfSafeText(item.label), styles: { fontStyle: 'bold' } },
    { content: toPdfSafeText(item.expectedValue?.trim() ?? '') },
    {
      content: toPdfSafeText(
        item.status ? formatInterviewCompensationStatusLabel(item.status) : '',
      ),
    },
    { content: toPdfSafeText(item.note?.trim() ?? '') },
  ]);

  autoTable(doc, {
    startY: y,
    margin: {
      left: FORM_A4_LAYOUT.marginLeftMm,
      right: FORM_A4_LAYOUT.marginRightMm,
      top: FORM_A4_LAYOUT.marginTopMm,
      bottom: FORM_A4_LAYOUT.marginBottomMm,
    },
    theme: 'grid',
    tableWidth: FORM_A4_LAYOUT.contentWidthMm,
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: [
      [
        { content: 'No', styles: { halign: 'center' } },
        { content: 'Komponen' },
        { content: 'Nilai / Ekspektasi Kandidat' },
        { content: 'Keselarasan HR' },
        { content: 'Catatan HR' },
      ],
    ],
    body: compRows,
    headStyles: {
      fillColor: PDF_TABLE_PALETTE.headerBlue,
      textColor: PDF_COLORS.white,
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 8.0,
      lineColor: PDF_TABLE_PALETTE.headerBlueLine,
      lineWidth: 0.22,
      cellPadding: { top: 2.2, right: 1.8, bottom: 2.2, left: 1.8 },
    },
    alternateRowStyles: {
      fillColor: PDF_TABLE_PALETTE.zebraRow,
    },
    columnStyles: {
      0: { cellWidth: 7, halign: 'center' },
      1: { cellWidth: 35 },
      2: { cellWidth: 36 },
      3: { cellWidth: 24 },
      4: { cellWidth: 38 },
    },
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.1,
      lineColor: PDF_TABLE_PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      cellPadding: { top: 2.1, right: 2, bottom: 2.1, left: 2 },
      valign: 'middle',
    },
  });

  y = getLastAutoTableY(doc, y) + 10.5;

  // Poin Handover HR untuk Interview User
  y = drawPlainSectionHeading(
    doc,
    y,
    'Poin Handover HR untuk Interview User',
    'Topik prioritas yang direkomendasikan HR untuk digali lebih dalam oleh pewawancara User / Manajemen.',
  );

  const handoverRows: RowInput[] = handoverItems.map((item) => [
    { content: '', styles: { halign: 'center' } },
    { content: toPdfSafeText(item.label) },
    { content: toPdfSafeText(item.note?.trim() ?? '') },
  ]);

  autoTable(doc, {
    startY: y,
    margin: {
      left: FORM_A4_LAYOUT.marginLeftMm,
      right: FORM_A4_LAYOUT.marginRightMm,
      top: FORM_A4_LAYOUT.marginTopMm,
      bottom: FORM_A4_LAYOUT.marginBottomMm,
    },
    theme: 'grid',
    tableWidth: FORM_A4_LAYOUT.contentWidthMm,
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: [
      [
        { content: 'Cek', styles: { halign: 'center' } },
        { content: 'Topik Klarifikasi Lanjutan oleh User / Manajemen' },
        { content: 'Catatan Handover HR' },
      ],
    ],
    body: handoverRows,
    headStyles: {
      fillColor: PDF_TABLE_PALETTE.headerBlue,
      textColor: PDF_COLORS.white,
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 8.0,
      lineColor: PDF_TABLE_PALETTE.headerBlueLine,
      lineWidth: 0.22,
      cellPadding: { top: 2.2, right: 1.8, bottom: 2.2, left: 1.8 },
    },
    alternateRowStyles: {
      fillColor: PDF_TABLE_PALETTE.zebraRow,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 81 },
      2: { cellWidth: 50 },
    },
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.1,
      lineColor: PDF_TABLE_PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      cellPadding: { top: 2.1, right: 2, bottom: 2.1, left: 2 },
      valign: 'middle',
    },
    didDrawCell: (data) => {
      if (data.section === 'body' && data.column.index === 0) {
        const item = handoverItems[data.row.index];
        if (!item) return;
        const cbSize = 3.4;
        const cbX = data.cell.x + (data.cell.width - cbSize) / 2;
        const cbY = data.cell.y + (data.cell.height - cbSize) / 2;
        drawPlainCheckbox(doc, cbX, cbY, cbSize, Boolean(item.checked));
      }
    },
  });

  y = getLastAutoTableY(doc, y) + 10.5;

  // Ringkasan Pertimbangan & Rekomendasi Tahap HR (no card/banner, plain black heading + blue full table head)
  const strengthsText = toPdfSafeText(details.strengthsSummary?.trim() ?? '');
  const clarificationText = toPdfSafeText(details.clarificationNotes?.trim() ?? '');
  const followUpText = toPdfSafeText(details.followUpNote?.trim() ?? '');

  y = drawPlainSectionHeading(
    doc,
    y,
    'Ringkasan Pertimbangan & Rekomendasi Tahap HR',
    'Keputusan rekomendasi HR serta poin pertimbangan utama sebelum tahap Interview User.',
  );
  y += 4;

  y = ensurePdfPageSpace(doc, y, INTERVIEW_RECOMMENDATION_OPTIONS.length * 8.5 + 8);
  for (const option of INTERVIEW_RECOMMENDATION_OPTIONS) {
    const selected = details.hrRecommendation === option.value;
    drawPlainCheckbox(doc, FORM_A4_LAYOUT.marginLeftMm + 1, y - 0.8, 3.4, selected);

    doc.setFont(PDF_FONT_FAMILY, 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...PDF_COLORS.inkBlack);
    doc.text(toPdfSafeText(option.label), FORM_A4_LAYOUT.marginLeftMm + 6.5, y);

    doc.setFont(PDF_FONT_FAMILY, 'normal');
    doc.setFontSize(7.6);
    doc.setTextColor(...PDF_COLORS.inkSecondary);
    const descLines = doc.splitTextToSize(
      toPdfSafeText(option.description),
      FORM_A4_LAYOUT.contentWidthMm - 6.5,
    ) as string[];
    descLines.forEach((line, lineIdx) => {
      doc.text(line, FORM_A4_LAYOUT.marginLeftMm + 6.5, y + 3.5 + lineIdx * 3.3);
    });
    y += 5.2 + Math.max(1, descLines.length) * 3.3;
  }

  y += 1;
  autoTable(doc, {
    startY: y,
    margin: {
      left: FORM_A4_LAYOUT.marginLeftMm,
      right: FORM_A4_LAYOUT.marginRightMm,
      top: FORM_A4_LAYOUT.marginTopMm,
      bottom: FORM_A4_LAYOUT.marginBottomMm,
    },
    theme: 'grid',
    tableWidth: FORM_A4_LAYOUT.contentWidthMm,
    rowPageBreak: 'avoid',
    showHead: 'everyPage',
    head: [
      [
        { content: 'Aspek Ringkasan & Pertimbangan HR' },
        { content: 'Uraian / Catatan' },
      ],
    ],
    body: [
      [
        {
          content: 'Kelebihan Utama Kandidat',
          styles: { fontStyle: 'bold', fillColor: PDF_TABLE_PALETTE.labelFill },
        },
        { content: strengthsText },
      ],
      [
        {
          content: 'Hal Perlu Perhatian / Klarifikasi Lanjutan',
          styles: { fontStyle: 'bold', fillColor: PDF_TABLE_PALETTE.labelFill },
        },
        { content: clarificationText },
      ],
      [
        {
          content: 'Rencana Tindak Lanjut HR',
          styles: { fontStyle: 'bold', fillColor: PDF_TABLE_PALETTE.labelFill },
        },
        { content: followUpText },
      ],
    ],
    headStyles: {
      fillColor: PDF_TABLE_PALETTE.headerBlue,
      textColor: PDF_COLORS.white,
      font: PDF_FONT_FAMILY,
      fontStyle: 'bold',
      fontSize: 8.0,
      lineColor: PDF_TABLE_PALETTE.headerBlueLine,
      lineWidth: 0.22,
      cellPadding: { top: 2.2, right: 2.5, bottom: 2.2, left: 2.5 },
    },
    columnStyles: {
      0: { cellWidth: 46 },
      1: { cellWidth: 94 },
    },
    styles: {
      font: PDF_FONT_FAMILY,
      fontSize: 8.2,
      lineColor: PDF_TABLE_PALETTE.border,
      lineWidth: 0.2,
      textColor: PDF_COLORS.inkBlack,
      minCellHeight: 8.5,
      cellPadding: { top: 2.2, right: 2.5, bottom: 2.2, left: 2.5 },
      valign: 'top',
    },
  });

  y = getLastAutoTableY(doc, y) + 10.5;

  // Pengesahan & Konfirmasi Handover HRGA (clean signature columns, no card boxes)
  y = ensurePdfPageSpace(doc, y, SIGNATURE_RULE_GAP_MM + 28);
  y = drawPlainSectionHeading(
    doc,
    y,
    'Pengesahan & Konfirmasi Handover HRGA',
  );
  y += 2;

  const sigLayout = resolveCombinedSignatureColumns({
    category: 'checklist-interview',
    primaryColumns: [
      {
        key: 'primary',
        header: 'Disiapkan Oleh (Interviewer HR / Pembuat Form)',
        roleTitle: details.interviewerTitle?.trim() || 'HR Personnel Staff / HRGA',
        signerName: details.interviewerName,
      },
    ],
    signatureConfig: request.signatureConfig,
    ackFallbackName: details.representativeName,
    ackFallbackTitle: details.representativeTitle,
  });

  const issueCity = resolveDocumentIssueCity(request.issueCity);
  const cityDateText = request.requestDate
    ? `${issueCity}, ${formatDateOnlyId(request.requestDate)}`
    : `${issueCity}, ....................`;
  const cityDateX =
    sigLayout.cityDateAlignment === 'left'
      ? FORM_A4_LAYOUT.leftX
      : sigLayout.cityDateAlignment === 'center'
        ? FORM_A4_LAYOUT.centerX
        : FORM_A4_LAYOUT.rightX;
  doc.setFont(PDF_FONT_FAMILY, 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...PDF_COLORS.inkBlack);
  doc.text(toPdfSafeText(cityDateText), cityDateX, y, {
    align: sigLayout.cityDateAlignment,
  });
  y += 5;

  const sigSlots = sigLayout.columns.map((col) => {
    const caption =
      col.key === 'primary'
        ? 'Interviewer / Pembuat Form'
        : col.key === 'ack'
          ? 'Tahap Lanjutan: Interview User / Arsip'
          : 'Persetujuan Pimpinan / User';
    return {
      role: col.header,
      name:
        col.signerName ||
        '( ................................. )',
      title: col.roleTitle || '',
      caption,
    };
  });

  const sigAlign = sigLayout.cityDateAlignment;
  const sigRows = chunkSignatureRows(sigSlots);
  let rowTopY = y;
  let maxBottomY = y + SIGNATURE_RULE_GAP_MM + 12;

  sigRows.forEach((rowSlots, rowIdx) => {
    if (rowIdx > 0) {
      rowTopY = maxBottomY + 8;
    }
    const count = Math.max(1, rowSlots.length);
    rowSlots.forEach((slot, idx) => {
      const { anchorX, colW, maxTextWidthMm } = resolveBorderlessSignatureColumnGeometry({
        leftX: FORM_A4_LAYOUT.leftX,
        rightX: FORM_A4_LAYOUT.rightX,
        colCount: count,
        colIndex: idx,
        alignment: sigAlign,
        wrapInsetMm: count === 1 ? 0 : 4,
      });
      const textAlign = sigAlign;
      const maxColTextW = count === 1 ? FORM_A4_LAYOUT.contentWidthMm * 0.65 : maxTextWidthMm;
      const sigLineW = count === 1 ? 48 : Math.min(48, Math.max(24, colW - 8));

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      const roleLines = doc.splitTextToSize(toPdfSafeText(slot.role), maxColTextW) as string[];
      roleLines.forEach((line, rIdx) => {
        doc.text(line, anchorX, rowTopY + rIdx * 3.8, { align: textAlign });
      });

      const lineY = rowTopY + SIGNATURE_RULE_GAP_MM + Math.max(0, roleLines.length - 1) * 3.8;
      doc.setDrawColor(...PDF_COLORS.inkBlack);
      doc.setLineWidth(0.25);
      if (sigAlign === 'left') {
        doc.line(anchorX, lineY, anchorX + sigLineW, lineY);
      } else if (sigAlign === 'right') {
        doc.line(anchorX - sigLineW, lineY, anchorX, lineY);
      } else {
        doc.line(anchorX - sigLineW / 2, lineY, anchorX + sigLineW / 2, lineY);
      }

      doc.setFont(PDF_FONT_FAMILY, 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...PDF_COLORS.inkBlack);
      doc.text(toPdfSafeText(slot.name), anchorX, lineY + 4.2, { align: textAlign });

      doc.setFont(PDF_FONT_FAMILY, 'normal');
      doc.setFontSize(7.4);
      doc.setTextColor(...PDF_COLORS.inkSecondary);
      const metaLines = doc.splitTextToSize(
        toPdfSafeText(`${slot.title} · ${slot.caption}`),
        maxColTextW,
      ) as string[];
      metaLines.forEach((line, lineIdx) => {
        doc.text(line, anchorX, lineY + 8.1 + lineIdx * 3.3, {
          align: textAlign,
        });
      });
      maxBottomY = Math.max(maxBottomY, lineY + 8.1 + Math.max(1, metaLines.length) * 3.3);
    });
  });

  const interviewTembusan = resolveEffectiveTembusanLines({
    category: request.category,
    requestCcList: request.ccList,
  });
  drawDocumentTembusanPdf(doc, {
    lines: interviewTembusan,
    leftX: FORM_A4_LAYOUT.leftX,
    startY: maxBottomY + 6,
    maxWidthMm: FORM_A4_LAYOUT.contentWidthMm,
    bottomLimitMm: FORM_A4_LAYOUT.heightMm - 24,
    newPageTopY: 22,
  });

  const pageCount = stampPdfA4Footers(
    doc,
    `${companyName} · Dokumen Internal HRGA (Rahasia)`,
    `Ref: ${request.documentNumber}`,
    FORM_A4_LAYOUT,
  );
  const bytes = new Uint8Array(doc.output('arraybuffer'));

  return {
    bytes,
    filename: makePdfFilename(request),
    pageCount,
    title: `Form Checklist Hasil Interview HR - ${candidateName}`,
  };
}
